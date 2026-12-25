import { DAYS, fixedTests, GOMAS, isMachine, MACHINES, Test } from '@/data/pruebas';

// Resultado guardado de una prueba
export type Result = {
  v?: number; // resultado (en CMJ, la media)
  r?: number; // derecha
  l?: number; // izquierda
  j?: (number | null)[]; // los 3 saltos
  x?: number; // dato extra: kg del balón, nivel, kg de la KB
  m?: string; // variante
  g?: string; // gomas: una letra por goma, por ejemplo "VRR"
  d?: number; // máquinas: día en que se hizo (0 = lunes)
  n?: string; // nota
  at?: number;
};

export const num = (x: number) => String(x).replace('.', ',');

export function hasValue(r?: Result | null) {
  return !!r && (r.v !== undefined || r.r !== undefined || r.l !== undefined);
}

// Limpia y valida lo que llega del móvil. null = vacío (se borra).
export function clean(t: Test, raw: any): Result | null {
  const n = (x: any, max: number) => {
    if (x === null || x === undefined || x === '') return undefined;
    if (typeof x !== 'number' || !Number.isFinite(x) || x < 0 || x > max) throw new Error('rango');
    return Math.round(x * 100) / 100;
  };
  const out: Result = {};
  if (t.kind === 'sides') {
    out.r = n(raw?.r, t.max);
    out.l = n(raw?.l, t.max);
  } else if (t.kind === 'jumps') {
    const j = [0, 1, 2].map((i) => n(raw?.j?.[i], t.max) ?? null);
    const ok = j.filter((x): x is number => x !== null);
    if (ok.length) {
      out.j = j;
      out.v = Math.round((ok.reduce((a, b) => a + b, 0) / ok.length) * 10) / 10;
    }
  } else {
    out.v = n(raw?.v, t.max);
  }
  if (t.extra) out.x = n(raw?.x, t.extra.max);
  if (t.variants?.some((v) => v.id === raw?.m)) out.m = raw.m;
  if (out.m === 'goma' && typeof raw?.g === 'string') {
    const g = GOMAS.map((x) => x.id.repeat(Math.min(2, [...raw.g].filter((c) => c === x.id).length))).join('');
    if (g) out.g = g;
  }
  if (isMachine(t.id) && Number.isInteger(raw?.d) && raw.d >= 0 && raw.d < DAYS.length) out.d = raw.d;
  const note = typeof raw?.n === 'string' ? raw.n.trim().slice(0, 140) : '';
  if (note) out.n = note;
  (Object.keys(out) as (keyof Result)[]).forEach((k) => out[k] === undefined && delete out[k]);
  return Object.keys(out).length ? out : null;
}

// Como se ha apuntado siempre: 20 · 4,5 (3) · 20 (goblet) · 12d / 10i
export function display(t: Test, r?: Result | null): string | number {
  if (!hasValue(r)) return '';
  if (t.kind === 'sides') {
    return [r!.r !== undefined && `${num(r!.r)}d`, r!.l !== undefined && `${num(r!.l)}i`].filter(Boolean).join(' / ');
  }
  // Gomas con vuestra forma de apuntar: VR, V2R…
  const gomas = GOMAS.map((x) => { const n = [...(r!.g || '')].filter((c) => c === x.id).length; return n ? (n > 1 ? `${n}${x.id}` : x.id) : ''; }).join('');
  const tags = [gomas || t.variants?.find((v) => v.id === r!.m)?.excel, r!.x !== undefined ? num(r!.x) : ''].filter(Boolean);
  return tags.length ? `${num(r!.v!)} (${tags.join(', ')})` : r!.v!;
}

// En qué día va cada máquina: { skierg: 0, … }. Nunca dos en el mismo día ni una marca sin día.
export function machineDays(results: Record<string, Result | null | undefined>): Record<string, number> {
  const out: Record<string, number> = {};
  const used = new Set<number>();
  const put = (id: string, d: number) => { out[id] = d; used.add(d); };
  const done = MACHINES.filter((m) => hasValue(results[m.id]) || results[m.id]?.n);
  for (const m of done) { const d = results[m.id]!.d; if (d !== undefined && !used.has(d)) put(m.id, d); }
  for (const m of done) {
    if (out[m.id] !== undefined) continue;
    const own = MACHINES.indexOf(m);
    put(m.id, !used.has(own) ? own : DAYS.findIndex((_, d) => !used.has(d)));
  }
  // Elegida, todavía sin resultado
  for (const m of MACHINES) { const d = results[m.id]?.d; if (out[m.id] === undefined && d !== undefined && !used.has(d)) put(m.id, d); }
  return out;
}

// Pruebas de un día para una persona, con su máquina si ya la ha elegido
export function testsOf(day: number, results: Record<string, Result | null | undefined>): string[] {
  const at = machineDays(results);
  return [...fixedTests(day), ...MACHINES.filter((m) => at[m.id] === day).map((m) => m.id)];
}
