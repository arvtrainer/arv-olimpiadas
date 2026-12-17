'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import Marcador, { Loaded } from '@/components/Marcador';
import Progreso from '@/components/Progreso';
import { api } from '@/components/http';
import { DAYS, dayTests, TESTS } from '@/data/pruebas';

const KEY = 'oli:pin';
const sess = {
  get: () => { try { return sessionStorage.getItem(KEY); } catch { return null; } },
  set: (v: string | null) => { try { v ? sessionStorage.setItem(KEY, v) : sessionStorage.removeItem(KEY); } catch {} },
};
type Ed = { id: string; name: string; open: boolean; days: string[] };
type Panel = { current: Ed; past: Ed[]; storage: boolean; history: { people: number; editions: string[]; at: number }; people: { id: string; name: string; done: string[] }[] };

export default function Trainer() {
  const [pin, setPin] = useState<string | null | undefined>(undefined);
  const [who, setWho] = useState<string | null>(null);
  useEffect(() => setPin(sess.get()), []);
  const out = useCallback(() => { sess.set(null); setPin(null); setWho(null); }, []);
  const headers = useMemo(() => ({ 'x-pin': pin || '' }), [pin]);
  if (pin === undefined) return <main className="screen" />;
  if (!pin) return <Login onOk={(p) => { sess.set(p); setPin(p); }} />;
  return who ? <Person id={who} headers={headers} back={() => setWho(null)} out={out} /> : <Main headers={headers} open={setWho} out={out} />;
}

function Login({ onOk }: { onOk: (p: string) => void }) {
  const [p, setP] = useState('');
  const [err, setErr] = useState('');
  return (
    <main className="screen enter">
      <div><img src="/logo-white.png" alt="ARV TRAINER" className="logo" /><h1 className="display" style={{ fontSize: 48 }}>Panel del equipo</h1></div>
      <form className="stack" onSubmit={async (e) => { e.preventDefault(); try { await api('/api/admin/auth', { method: 'POST', body: { pin: p } }); onOk(p); } catch (x: any) { setErr(x.message); } }}>
        <div className="field"><label htmlFor="p">Código de entrenadores</label><input id="p" type="password" inputMode="numeric" autoComplete="off" className="input pin" value={p} onChange={(e) => { setP(e.target.value); setErr(''); }} /></div>
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn">Entrar</button>
        <a className="link" href="/">Volver a la entrada de clientes</a>
      </form>
    </main>
  );
}

function Main({ headers, open, out }: { headers: Record<string, string>; open: (id: string) => void; out: () => void }) {
  const [d, setD] = useState<Panel | null>(null);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [qr, setQr] = useState('');
  const [add, setAdd] = useState('');
  const [name, setName] = useState('');
  const [fresh, setFresh] = useState('');
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [up, setUp] = useState<{ bad?: boolean; t: string } | null>(null);

  const load = useCallback(async () => {
    try { const x = await api('/api/admin', { headers }); setD(x); setName(x.current.name); } catch (e: any) { e.status === 401 ? out() : setErr(e.message); }
  }, [headers, out]);
  useEffect(() => { load(); }, [load]);

  const act = async (fn: () => Promise<any>) => {
    setErr('');
    try { const r = await fn(); await load(); return r; } catch (e: any) { setErr(e.message); }
  };
  const patch = (body: any) => act(() => api('/api/admin', { method: 'PATCH', headers, body }));
  const excel = async (ed: Ed) => {
    setBusy(true); setErr('');
    try {
      const r = await fetch(`/api/admin/excel?ed=${ed.id}`, { headers });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'No se ha podido descargar.');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(await r.blob());
      a.download = r.headers.get('content-disposition')?.match(/"(.+)"/)?.[1] || 'olimpiadas-arv.xlsx';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  };

  const upload = async (f?: File) => {
    if (!f) return;
    setUp({ t: 'Leyendo el Excel…' });
    try {
      const r = await fetch('/api/admin/historial', { method: 'POST', headers, body: f });
      const x = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(x.error || 'No se ha podido subir.');
      setUp({ t: `Listo: ${x.people} personas y ${x.editions.length} ediciones cargadas.` });
      load();
    } catch (e: any) { setUp({ bad: true, t: e.message }); }
  };

  if (!d) return <main className="screen wide"><p className={err ? 'error' : 'muted'}>{err || 'Cargando…'}</p></main>;
  const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const shown = d.people.filter((p) => norm(p.name).includes(norm(q)));
  const active = d.people.filter((p) => p.done.length).length;

  return (
    <main className="screen wide">
      <div className="top"><img src="/logo-white.png" alt="ARV TRAINER" /><button className="link" onClick={out}>Salir</button></div>
      <div className="hello">
        <div><p className="muted">{d.current.open ? 'Abierta: los clientes pueden apuntar' : 'Cerrada: los clientes solo pueden ver'}</p><h1 className="display">Olimpiadas {d.current.name}</h1></div>
      </div>
      {!d.storage && <p className="warn">Falta conectar la base de datos en Vercel. Hasta entonces, las marcas no se guardan.</p>}
      {err && <p className="error" role="alert" style={{ marginBottom: 12 }}>{err}</p>}
      <div className="two">
        <button className="btn" disabled={busy || !active} onClick={() => excel(d.current)}>{busy ? 'Preparando…' : 'Descargar Excel'}</button>
        <button className="btn line" onClick={async () => setQr(await QRCode.toDataURL(location.origin, { width: 900, margin: 2, color: { dark: '#0b1d40' } }))}>Mostrar QR</button>
      </div>

      <section className="sec">
        <h2 className="display">{active === 1 ? '1 persona con marcas' : `${active} personas con marcas`}</h2>
        <input className="input" type="search" aria-label="Buscar persona" placeholder="Buscar por nombre" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="list" style={{ marginTop: 12 }}>
          {shown.map((p) => (
            <button key={p.id} className="person" onClick={() => open(p.id)}>
              <span className="nm">{p.name}</span>
              <span className="mini" aria-hidden>{DAYS.map((_, i) => { const t = dayTests(i); const f = t.filter((x) => p.done.includes(x)).length / t.length; return <i key={i}><b className={f === 1 ? 'full' : ''} style={{ height: `${f * 100}%` }} /></i>; })}</span>
              <span className="ct">{p.done.length}/{TESTS.length}</span>
            </button>
          ))}
          {!shown.length && <p className="muted" style={{ padding: '14px 0' }}>{q ? 'Nadie con ese nombre. Puedes añadirlo aquí abajo.' : 'Todavía no ha entrado nadie. Muestra el QR en la tele para empezar.'}</p>}
        </div>
      </section>

      <section className="sec">
        <h2 className="display">Apuntar por alguien sin móvil</h2>
        <form className="row" onSubmit={async (e) => { e.preventDefault(); const r = await act(() => api('/api/admin/persona', { method: 'POST', headers, body: { name: add } })); if (r) { setAdd(''); open(r.id); } }}>
          <input className="input" aria-label="Nombre y apellido" placeholder="Nombre y apellido" maxLength={60} value={add} onChange={(e) => setAdd(e.target.value)} />
          <button className="btn line">Añadir</button>
        </form>
      </section>

      <section className="sec stack">
        <h2 className="display" style={{ margin: 0 }}>Ajustes de la edición</h2>
        <form className="row" onSubmit={(e) => { e.preventDefault(); patch({ name }); }}>
          <input className="input" aria-label="Nombre de la edición" maxLength={30} value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn line" disabled={name === d.current.name}>Cambiar nombre</button>
        </form>
        <div className="row"><span className="flabel">El cuarto día es</span>{['Jueves', 'Viernes'].map((x) => <button key={x} className="opt" aria-pressed={d.current.days[3] === x} onClick={() => patch({ day4: x })}>{x}</button>)}</div>
        <button className="btn line" onClick={() => patch({ open: !d.current.open })}>{d.current.open ? 'Cerrar edición' : 'Volver a abrir'}</button>
      </section>

      <section className="sec stack">
        <h2 className="display" style={{ margin: 0 }}>Marcas de ediciones anteriores</h2>
        <p className="muted">{d.history.people ? `Hay ${d.history.people} personas cargadas, de: ${d.history.editions.join(', ')}. Si corriges el Excel, súbelo otra vez y se sustituye.` : 'Sube el Excel de las Olimpiadas y cada cliente verá sus marcas anteriores en «Mi progreso».'}</p>
        <label className="btn line file">{d.history.people ? 'Volver a subir el Excel' : 'Subir el Excel'}<input type="file" accept=".xlsx" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} /></label>
        {up && <p className={up.bad ? 'error' : ''} role="status">{up.t}</p>}
      </section>

      <section className="sec stack">
        <h2 className="display" style={{ margin: 0 }}>Empezar otra edición</h2>
        <p className="muted">Todos empiezan de cero y la edición actual pasa a la lista de anteriores. Nadie tiene que registrarse otra vez.</p>
        <div className="row">
          <input className="input" aria-label="Nombre de la edición nueva" placeholder="Por ejemplo: Abril 2027" maxLength={30} value={fresh} onChange={(e) => { setFresh(e.target.value); setSure(false); }} />
          {!sure && <button className="btn line" disabled={!fresh.trim()} onClick={() => setSure(true)}>Empezar edición</button>}
        </div>
        {sure && <div className="row"><button className="btn" onClick={async () => { if (await act(() => api('/api/admin', { method: 'POST', headers, body: { name: fresh } }))) { setFresh(''); setSure(false); } }}>Sí, cerrar {d.current.name} y empezar {fresh}</button><button className="btn line" onClick={() => setSure(false)}>Cancelar</button></div>}
        {d.past.map((e) => <button key={e.id} className="btn line" disabled={busy} onClick={() => excel(e)}>Descargar Excel de {e.name}</button>)}
      </section>

      {qr && <div className="qr" role="dialog" aria-label="Código QR"><h2 className="display">Apunta tus marcas</h2><img src={qr} alt="QR para entrar en las Olimpiadas" /><p>{location.host}</p><button className="btn line" style={{ width: 'auto' }} onClick={() => setQr('')}>Cerrar</button></div>}
    </main>
  );
}

function Person({ id, headers, back, out }: { id: string; headers: Record<string, string>; back: () => void; out: () => void }) {
  const url = `/api/admin/persona/${id}`;
  const [d, setD] = useState<Loaded | null>(null);
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<{ bad?: boolean; t: string } | null>(null);
  const [del, setDel] = useState(false);
  const [prog, setProg] = useState(false);
  const [h, setH] = useState<{ linked: string[]; auto: boolean; names: { key: string; name: string }[] } | null>(null);
  const [n, setN] = useState(0);
  const load = useCallback(async () => {
    try { const x = await api(url, { headers }); setD(x); setName(x.name); } catch (e: any) { e.status === 401 ? out() : setMsg({ bad: true, t: e.message }); }
  }, [url, headers, out]);
  useEffect(() => { load(); }, [load]);
  const act = async (opts: any, ok: string) => { try { await api(url, { headers, ...opts }); setMsg({ t: ok }); return true; } catch (e: any) { setMsg({ bad: true, t: e.message }); } };
  return (
    <main className="screen wide">
      <div className="top"><button className="link" onClick={back}>Volver a la lista</button></div>
      {d && <div className="tabs" role="tablist" aria-label="Secciones">
          <button role="tab" aria-selected={!prog} onClick={() => { setProg(false); load(); }}>Apuntar</button>
          <button role="tab" aria-selected={prog} onClick={() => setProg(true)}>Progreso</button>
        </div>}
      {d && prog && <>
        <p className="display" style={{ fontSize: 30, marginTop: 18 }}>{d.name}</p>
        <Progreso key={n} url={`${url}/progreso`} headers={headers} onData={setH} />
        {h && h.names.length > 0 && <section className="sec stack">
          <h2 className="display" style={{ margin: 0 }}>Nombre en el Excel</h2>
          <p className="muted">{h.linked.length ? 'Las marcas anteriores salen de estos nombres. Quita el que no sea suyo.' : 'No se ha encontrado en ediciones anteriores. Si ha venido, elige su nombre en la lista.'}</p>
          {h.linked.map((k) => <div className="row" key={k}><b style={{ flex: 1 }}>{h.names.find((x) => x.key === k)?.name}</b><button className="opt" onClick={async () => { if (await act({ method: 'PATCH', body: { hist: h.linked.filter((x) => x !== k) } }, 'Nombre quitado.')) setN(n + 1); }}>Quitar</button></div>)}
          <select className="input" aria-label="Añadir un nombre del Excel" value="" onChange={async (e) => { if (await act({ method: 'PATCH', body: { hist: [...h.linked, e.target.value] } }, 'Nombre añadido.')) setN(n + 1); }}>
            <option value="" disabled>Añadir un nombre del Excel</option>
            {h.names.filter((x) => !h.linked.includes(x.key)).map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}
          </select>
        </section>}
      </>}
      {d && !prog && <Marcador url={url} headers={headers} data={d} cacheKey={`t:${id}`} onAuthLost={out} />}
      <section className="sec stack">
        {msg && <p className={msg.bad ? 'error' : 'muted'} role="status">{msg.t}</p>}
        {d && <>
          <h2 className="display" style={{ margin: 0 }}>Datos de la persona</h2>
          <div className="row"><input className="input" aria-label="Nombre y apellidos" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /><button className="btn line" disabled={name === d.name} onClick={async () => { if (await act({ method: 'PATCH', body: { name } }, 'Nombre cambiado.')) setD({ ...d, name }); }}>Cambiar nombre</button></div>
          <button className="btn line" onClick={() => act({ method: 'PATCH', body: { resetPin: true } }, 'Código reiniciado. La próxima vez que entre, elegirá uno nuevo.')}>Ha olvidado su código</button>
          {!del ? <button className="link" onClick={() => setDel(true)}>Borrar a esta persona</button>
            : <><p className="error">Se borrarán {d.name} y todas las marcas apuntadas en la app, también las de otras ediciones. No se puede deshacer.</p><div className="two"><button className="btn danger" onClick={async () => { if (await act({ method: 'DELETE' }, '')) back(); }}>Borrar</button><button className="btn line" onClick={() => setDel(false)}>Cancelar</button></div></>}
        </>}
      </section>
    </main>
  );
}
