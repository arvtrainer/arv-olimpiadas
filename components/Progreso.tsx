'use client';

import { useCallback, useEffect, useState } from 'react';
import { DAYS, isMachine, testById, TESTS } from '@/data/pruebas';
import { LISTS, Profile } from '@/lib/historial';
import { num } from '@/lib/resultado';
import { api } from './http';

const GROUPS = ['Potencia', 'Fuerza', 'Resistencia'];
const groupOf = (id: string) => {
  if (isMachine(id)) return 2;
  for (const b of DAYS.flat()) if (b.items.some((i) => typeof i !== 'string' && i.t === id)) return GROUPS.findIndex((g) => b.title.startsWith(g));
  return 1;
};
const short = (n: string) => n.replace(/^([A-Za-zÁ-ú]{3})[A-Za-zÁ-ú]*\s+(?:20)?(\d\d)$/, '$1 $2');

export default function Progreso({ url, headers, onData }: { url: string; headers: Record<string, string>; onData?: (d: any) => void }) {
  const [d, setD] = useState<Profile | null>(null);
  const [err, setErr] = useState('');
  const [g, setG] = useState(1);
  const load = useCallback(async () => {
    setErr('');
    try { const x = await api(url, { headers }); setD(x); onData?.(x); } catch (e: any) { setErr(e.message); }
  }, [url, headers, onData]);
  useEffect(() => { load(); }, [load]);

  if (err) return <div className="stack sec"><p className="error">{err}</p><button className="btn line" onClick={load}>Volver a intentarlo</button></div>;
  if (!d) return <p className="muted sec">Buscando tus marcas…</p>;
  if (!d.editions.length) return (
    <div className="sec"><h2 className="display">Todavía no hay marcas</h2><p className="muted">Cuando apuntes la primera, aparecerá aquí. Si has venido a otras ediciones y no salen, díselo a tu entrenador.</p></div>
  );
  const name = (id: string) => d.editions.find((e) => e.id === id)!.name;
  const tests = TESTS.filter((t) => d.tests[t.id] && groupOf(t.id) === g);

  return (
    <div className="prog">
      <p className="muted" style={{ marginTop: 14 }}>Tus marcas de: {d.editions.map((e) => e.name).join(', ')}.</p>
      <div className="opts" role="group" aria-label="Tipo de prueba" style={{ marginTop: 14 }}>
        {GROUPS.map((x, i) => <button key={x} className="opt" aria-pressed={g === i} onClick={() => setG(i)}>{x}</button>)}
      </div>
      {!tests.length && <p className="muted sec">No hay marcas de {GROUPS[g].toLowerCase()} todavía.</p>}
      {tests.map((t) => {
        const series = [...new Set(d.tests[t.id].map((m) => m.s))];
        return (
          <section className="ptest" key={t.id}>
            <h3>{t.name}</h3>
            {series.map((s) => {
              const marks = d.tests[t.id].filter((m) => m.s === s);
              const chart = LISTS.includes(t.id) ? [] : marks.filter((m) => m.v !== undefined);
              const list = chart.length > 1 ? marks.filter((m) => m.v === undefined || m.a) : marks;
              return (
                <div className="pser" key={s}>
                  {s && <p className="flabel">{s}</p>}
                  {chart.length > 1 && <Line unit={testById[t.id].unit} points={chart.map((m) => ({ x: short(name(m.ed)), y: m.v! }))} />}
                  {list.map((m, i) => (
                    <p className="prow" key={i}>
                      <span className="muted">{name(m.ed)}</span>
                      <span><b className={m.v !== undefined || (/\d/.test(m.t) && m.t.length < 18) ? 'big' : ''}>{m.t}</b>{m.v !== undefined && <small> {t.unit}</small>}{m.a && <em>{m.a}</em>}</span>
                    </p>
                  ))}
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}

// Una sola línea, con el valor escrito en cada edición
function Line({ points, unit }: { points: { x: string; y: number }[]; unit: string }) {
  const W = 340, H = 132, L = 30, R = 30, T = 34, B = 28;
  const ys = points.map((p) => p.y);
  const lo = Math.min(...ys), hi = Math.max(...ys);
  const px = (i: number) => L + (i * (W - L - R)) / (points.length - 1);
  const py = (y: number) => (hi === lo ? (T + H - B) / 2 : T + ((hi - y) / (hi - lo)) * (H - T - B - 8));
  return (
    <svg className="line" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={points.map((p) => `${p.x}: ${num(p.y)} ${unit}`).join('. ')}>
      <line x1={0} x2={W} y1={H - B + 4} y2={H - B + 4} className="base" />
      <polyline points={points.map((p, i) => `${px(i)},${py(p.y)}`).join(' ')} />
      {points.map((p, i) => (
        <g key={i}>
          <circle cx={px(i)} cy={py(p.y)} r={5.5} />
          <text className="val" x={px(i)} y={py(p.y) - 13}>{num(p.y)}{i === points.length - 1 && <tspan className="un"> {unit}</tspan>}</text>
          <text className="ax" x={px(i)} y={H - 6}>{p.x}</text>
        </g>
      ))}
    </svg>
  );
}
