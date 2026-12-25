'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Block, DAYS, daySize, GOMAS, MACHINES, Test, testById, TESTS } from '@/data/pruebas';
import { clean, hasValue, machineDays, num, Result, testsOf } from '@/lib/resultado';
import { api, local } from './http';

// Lo que hay escrito en pantalla (texto), antes de convertirlo en números
type Draft = { v: string; r: string; l: string; j: string[]; x: string; m: string; g: string; n: string; d?: number };
const str = (x?: number | null) => (x === undefined || x === null ? '' : num(x));
const toDraft = (r?: Result): Draft => ({ v: str(r?.v), r: str(r?.r), l: str(r?.l), j: [0, 1, 2].map((i) => str(r?.j?.[i])), x: str(r?.x), m: r?.m || '', g: r?.g || '', n: r?.n || '', d: r?.d });
const parse = (s: string) => {
  const c = s.trim().replace(',', '.');
  if (!c) return undefined;
  return /^\d+(\.\d*)?$|^\.\d+$/.test(c) ? parseFloat(c) : NaN;
};
const raw = (d: Draft) => ({ v: parse(d.v), r: parse(d.r), l: parse(d.l), j: d.j.map(parse), x: parse(d.x), m: d.m, g: d.g, n: d.n, d: d.d });
const result = (t: Test, d: Draft): { ok: boolean; r: Result | null } => {
  try { return { ok: true, r: clean(t, raw(d)) }; } catch { return { ok: false, r: null }; }
};

export type Loaded = { name: string; edition: { id: string; name: string; open: boolean; days: string[] }; results: Record<string, Result> };

export default function Marcador({ url, headers, data, readOnly, cacheKey, onAuthLost }: {
  url: string; headers: Record<string, string>; data: Loaded; readOnly?: boolean; cacheKey: string; onAuthLost: () => void;
}) {
  const { edition } = data;
  const pendingKey = `oli:pend:${cacheKey}:${edition.id}`;
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() => {
    const d = Object.fromEntries(TESTS.map((t) => [t.id, toDraft(data.results[t.id])]));
    try { if (!readOnly) Object.assign(d, JSON.parse(local.get(pendingKey) || '{}')); } catch {}
    return d;
  });
  const ref = useRef(drafts);
  const dirty = useRef<Set<string>>(new Set());
  const busy = useRef(false);
  const timer = useRef<any>(null);
  const [status, setStatus] = useState<{ kind: '' | 'saving' | 'ok' | 'bad'; text: string }>({ kind: '', text: '' });

  const persist = useCallback(() => {
    const p = Object.fromEntries([...dirty.current].map((id) => [id, ref.current[id]]));
    local.set(pendingKey, dirty.current.size ? JSON.stringify(p) : null);
  }, [pendingKey]);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (busy.current) return;
    busy.current = true;
    let saved = false;
    let failed = false;
    for (;;) {
      const id = [...dirty.current].find((i) => result(testById[i], ref.current[i]).ok);
      if (!id) break;
      const sent = ref.current[id];
      try {
        await api(url, { method: 'PUT', headers, body: { edition: edition.id, test: id, value: result(testById[id], sent).r } });
        saved = true;
        if (ref.current[id] === sent) dirty.current.delete(id);
        persist();
      } catch (e: any) {
        failed = true;
        if (e.status === 401) { busy.current = false; return onAuthLost(); }
        const retry = e.status === 0 || e.status >= 500;
        setStatus({ kind: 'bad', text: retry ? 'Sin conexión. Tus marcas están en este móvil y se guardarán solas.' : e.message });
        if (retry) timer.current = setTimeout(flush, 5000);
        break;
      }
    }
    busy.current = false;
    if (saved && !failed) setStatus(dirty.current.size ? { kind: 'bad', text: 'Hay un número por revisar.' } : { kind: 'ok', text: 'Guardado' });
  }, [url, headers, edition.id, persist, onAuthLost]);

  useEffect(() => {
    // Recupera lo que quedó sin enviar la última vez
    if (!readOnly) try { Object.keys(JSON.parse(local.get(pendingKey) || '{}')).forEach((id) => testById[id] && dirty.current.add(id)); } catch {}
    if (dirty.current.size) flush();
    const go = () => { if (dirty.current.size) flush(); };
    document.addEventListener('visibilitychange', go);
    window.addEventListener('online', go);
    return () => {
      go();
      clearTimeout(timer.current);
      document.removeEventListener('visibilitychange', go);
      window.removeEventListener('online', go);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const change = (id: string, patch: Partial<Draft>) => {
    ref.current = { ...ref.current, [id]: { ...ref.current[id], ...patch } };
    setDrafts(ref.current);
    dirty.current.add(id);
    persist();
    const ok = result(testById[id], ref.current[id]).ok;
    setStatus(ok ? { kind: 'saving', text: 'Guardando…' } : { kind: 'bad', text: 'Revisa el número: no parece correcto.' });
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 700);
  };

  const isDone = (id: string) => { const x = result(testById[id], drafts[id]); return x.ok && hasValue(x.r); };
  // Lo escrito, aunque el número aún no sea válido, para saber qué máquina va en cada día
  const typed = Object.fromEntries(MACHINES.map(({ id }) => { const x = drafts[id]; return [id, { v: x.v.trim() ? 0 : undefined, n: x.n.trim() || undefined, d: x.d } as Result]; }));
  const at = machineDays(typed);
  const counts = DAYS.map((_, d) => testsOf(d, typed).filter(isDone).length);
  const total = counts.reduce((a, b) => a + b, 0);

  // Elige la máquina del día. Si ya había una con marca, la marca pasa a la nueva: se había elegido mal.
  const pick = (id: string) => {
    const old = MACHINES.find((m) => at[m.id] === day)?.id;
    if (old === id) { if (!typed[id].v && typed[id].v !== 0 && !typed[id].n) change(id, { d: undefined }); return; }
    const from = old ? ref.current[old] : null;
    if (old) change(old, { v: '', n: '', d: undefined });
    change(id, { v: from?.v || '', n: from?.n || '', d: day });
  };

  const [day, setDay] = useState(() => {
    const today = new Date().toLocaleDateString('es-ES', { weekday: 'long', timeZone: 'Europe/Madrid' });
    const i = edition.days.findIndex((d) => d.toLowerCase() === today);
    return i >= 0 ? i : Math.max(0, counts.findIndex((c, d) => c < daySize(d)));
  });

  return (
    <>
      <div className="hello">
        <div>
          <p className="muted">Olimpiadas {edition.name}</p>
          <h1 className="display">{data.name}</h1>
        </div>
        <div className="tot" aria-label={`${total} de ${TESTS.length} pruebas apuntadas`}>{total}<small>/{TESTS.length}</small></div>
      </div>
      <div className="track" role="tablist" aria-label="Días">
        {DAYS.map((_, d) => {
          const n = daySize(d);
          return (
            <button key={d} role="tab" aria-selected={d === day} className="lane" onClick={() => setDay(d)}>
              <span className="fill" style={{ position: 'absolute', width: `${(counts[d] / n) * 100}%` }} />
              <span className="nm">{edition.days[d]}</span>
              <span className="ct">{counts[d]} de {n}</span>
            </button>
          );
        })}
      </div>
      {readOnly
        ? <p className="status">Edición cerrada. Puedes ver tus marcas, pero no cambiarlas.</p>
        : <p className={`status ${status.kind}`} role="status">{status.text || 'Escribe cada resultado y se guarda solo.'}</p>}
      <details className="how">
        <summary>Cómo hacer las 3 series de fuerza</summary>
        <ol>
          <li>Menos peso, con las mismas repeticiones que la prueba.</li>
          <li>Más peso, cerca del de la prueba o igual, con menos repeticiones.</li>
          <li><b>La prueba.</b> Este es el resultado que apuntas.</li>
        </ol>
      </details>
      {DAYS[day].map((b: Block) => (
        <section className="block" key={`${day}-${b.title}`}>
          <h2 className="display">{b.title}</h2>
          <p className="muted">{b.format}</p>
          {b.items.map((it) => typeof it === 'string'
            ? <p className="rest" key={it}>{it}</p>
            : <Row key={it.t} t={testById[it.t]} d={drafts[it.t]} off={!!readOnly} change={(p) => change(it.t, p)} />)}
          {b.machine && <Machines day={day} days={edition.days} at={at} typed={typed} off={!!readOnly} pick={pick} />}
          {b.machine && MACHINES.filter((m) => at[m.id] === day).map((m) => <Row key={m.id} t={testById[m.id]} d={drafts[m.id]} off={!!readOnly} change={(p) => change(m.id, { d: day, ...p })} />)}
        </section>
      ))}
      {total === TESTS.length && (
        <div className="done">
          <h2 className="display">Las 25 pruebas, hechas</h2>
          <p>Tienes todas tus marcas apuntadas. Toca cualquier día para repasarlas.</p>
        </div>
      )}
    </>
  );
}

function Machines({ day, days, at, typed, off, pick }: { day: number; days: string[]; at: Record<string, number>; typed: Record<string, Result>; off: boolean; pick: (id: string) => void }) {
  const mine = MACHINES.find((m) => at[m.id] === day)?.id;
  return (
    <div className="machines">
      <p className="ask" id="maq">{off ? 'Máquina del día' : mine ? 'Tu máquina de este día' : '¿Qué máquina has hecho este día?'}</p>
      <div className="grid" role="group" aria-labelledby="maq">
        {MACHINES.map((m) => {
          const used = at[m.id] !== undefined && at[m.id] !== day && (typed[m.id].v !== undefined || typed[m.id].n !== undefined);
          return (
            <button key={m.id} className="opt" aria-pressed={mine === m.id} disabled={off || used} onClick={() => pick(m.id)}>
              {m.label}{used && <small>Hecha el {days[at[m.id]].toLowerCase()}</small>}
            </button>
          );
        })}
      </div>
      {!mine && !off && <p className="muted">Elige la que estaba libre. Cada día toca una distinta.</p>}
    </div>
  );
}

function Num({ label, value, max, unit, sm, off, set }: { label: string; value: string; max: number; unit: string; sm?: boolean; off: boolean; set: (s: string) => void }) {
  const p = parse(value);
  const err = p !== undefined && (Number.isNaN(p) || p > max);
  return (
    <span className={`mark ${sm ? 'sm' : ''}`}>
      <input aria-label={label} aria-invalid={err} className={err ? 'err' : value ? 'has' : ''} inputMode="decimal" autoComplete="off" maxLength={6} value={value} disabled={off}
        onChange={(e) => set(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      {unit && <span className="u">{unit}</span>}
    </span>
  );
}

function Row({ t, d, off, change }: { t: Test; d: Draft; off: boolean; change: (p: Partial<Draft>) => void }) {
  const [note, setNote] = useState(!!d.n);
  const { ok, r } = result(t, d);
  return (
    <div className="test">
      <div className="main">
        <span className="no">{t.n}</span>
        <span className="ttl">{t.name}</span>
        {t.kind ? (t.kind === 'jumps' && ok && r?.v !== undefined ? <span className="mark"><b className="display" style={{ fontSize: 28 }}>{num(r.v)}</b><span className="u">cm</span></span> : <span />)
          : <Num label={`${t.name}, resultado en ${t.unit}`} value={d.v} max={t.max} unit={t.unit} off={off} set={(v) => change({ v })} />}
      </div>
      <div className="more">
        {t.kind === 'sides' && (
          <div className="marks">
            <div><span className="flabel">Derecha</span><Num label={`${t.name}, derecha`} value={d.r} max={t.max} unit="reps" off={off} set={(r) => change({ r })} /></div>
            <div><span className="flabel">Izquierda</span><Num label={`${t.name}, izquierda`} value={d.l} max={t.max} unit="reps" off={off} set={(l) => change({ l })} /></div>
          </div>
        )}
        {t.kind === 'jumps' && (
          <div className="marks">
            {[0, 1, 2].map((i) => <div key={i}><span className="flabel">Salto {i + 1}</span><Num sm label={`Salto ${i + 1} en centímetros`} value={d.j[i]} max={t.max} unit="" off={off} set={(x) => change({ j: d.j.map((y, k) => (k === i ? x : y)) })} /></div>)}
          </div>
        )}
        {t.variants && (
          <div className="opts" role="group" aria-label="Variante">
            {t.variants.map((v) => <button key={v.id} className="opt" aria-pressed={d.m === v.id} disabled={off} onClick={() => change({ m: d.m === v.id ? '' : v.id })}>{v.label}</button>)}
          </div>
        )}
        {t.id === 'chin-ups' && d.m === 'goma' && (
          <div>
            <span className="flabel">¿Qué gomas? Toca dos veces si usas dos iguales.</span>
            <div className="opts" style={{ marginTop: 6 }}>
              {GOMAS.map((x) => {
                const n = [...d.g].filter((c) => c === x.id).length;
                return <button key={x.id} className="opt" aria-pressed={n > 0} disabled={off} onClick={() => change({ g: n === 2 ? d.g.replaceAll(x.id, '') : d.g + x.id })}>{x.name.charAt(0).toUpperCase() + x.name.slice(1)}{n > 1 ? ' x2' : ''}</button>;
              })}
            </div>
          </div>
        )}
        {t.variants && hasValue(r) && !d.m && !off && <p className="error">Elige qué variante has hecho.</p>}
        {t.extra && (
          <div className="row"><span className="flabel">{t.extra.label}</span><Num sm label={`${t.name}, ${t.extra.label}`} value={d.x} max={t.extra.max} unit={t.extra.unit} off={off} set={(x) => change({ x })} /></div>
        )}
        {t.hint && !off && <p className="muted">{t.hint}</p>}
        {!ok && <p className="error">Escribe solo un número de 0 a {t.max}, por ejemplo 17,5.</p>}
        {note ? <input className="note" aria-label={`Nota de ${t.name}`} placeholder="Por ejemplo: banco alto" maxLength={140} value={d.n} disabled={off} onChange={(e) => change({ n: e.target.value })} />
          : !off && <button className="link" style={{ padding: '6px 0' }} onClick={() => setNote(true)}>Añadir nota</button>}
      </div>
    </div>
  );
}
