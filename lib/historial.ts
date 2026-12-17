import type ExcelJS from 'exceljs';
import { GOMAS, Test, TESTS, testById } from '@/data/pruebas';
import { display, hasValue, num, Result } from './resultado';

// Una marca lista para enseñar en "Mi progreso".
// s: condición con la que se hizo (balón de 3 kg, goblet…). Cada condición lleva su propia gráfica.
// v: número que va a la gráfica. Si falta, la marca se enseña solo como texto.
// t: marca escrita. a: detalle (goma, nivel, nota).
export type Mark = { s: string; t: string; v?: number; a?: string };
export type HistEdition = { id: string; name: string };
export type HistFile = { editions: HistEdition[]; people: Record<string, { name: string; marks: Record<string, Record<string, Mark>> }> };

// En estas pruebas cada marca se apunta con su goma, nivel o pierna, en una sola lista.
export const LISTS = ['chin-ups', 'flexiones', 'sentadilla-1p'];

export const norm = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

/* ---------- Gomas ---------- */
const JOIN = (a: string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} y ${a[a.length - 1]}`);
export function gomasText(code: string) {
  const parts = GOMAS.flatMap((g) => {
    const n = [...code].filter((c) => c === g.id).length;
    return n ? [n > 1 ? `${n} ${g.plural}` : g.name] : [];
  });
  return parts.length ? `${code.length > 1 ? 'Gomas' : 'Goma'} ${JOIN(parts)}` : '';
}
// "V2R", "m+r", "2 negras + roja", "goma negra fina" -> "VRR", "MR", "NNR", "N"
function readGomas(s: string): string | null {
  let x = norm(s.replace(/\+/g, ' ')).replace(/\b(gomas?|fina|con)\b/g, ' ');
  x = x.replace(/\bverdes?\b/g, 'v').replace(/\brojas?\b/g, 'r').replace(/\bnegras?\b/g, 'n').replace(/\bmoradas?\b/g, 'm').replace(/\s+/g, '');
  if (!/^(\d?[vrmn])+$/.test(x)) return null;
  const all = [...x.matchAll(/(\d?)([vrmn])/g)].map(([, n, c]) => c.toUpperCase().repeat(Number(n || 1))).join('');
  return GOMAS.map((g) => [...all].filter((c) => c === g.id).join('')).join('');
}

/* ---------- Marcas escritas a mano en el Excel ---------- */
const N = '\\d+(?:[.,]\\d+)?';
const toN = (s: string) => parseFloat(s.replace(',', '.'));

export function readCell(t: Test, cell: any): Mark | null {
  if (cell && typeof cell === 'object' && !(cell instanceof Date)) cell = cell.result ?? cell.text ?? cell.richText?.map((r: any) => r.text).join('') ?? null;
  if (cell === null || cell === undefined || cell === '') return null;
  // Excel convirtió "10/12" en fecha: se recupera día/mes
  if (cell instanceof Date) return { s: '', t: `${cell.getUTCDate()}/${cell.getUTCMonth() + 1}` };
  if (typeof cell === 'number') {
    const v = Math.round(cell * 100) / 100;
    if (t.id === 'chest-pass' || t.id === 'oh-throw') return { s: 'Balón sin apuntar', t: num(v), v };
    if (t.id === 'swing') return { s: 'KB sin apuntar', t: num(v), v };
    return { s: '', t: num(v), v };
  }
  const s = String(cell).replace(/\s+/g, ' ').trim();
  if (!s || /^nada( \(tgu\))?$/i.test(s)) return null;
  const text: Mark = { s: '', t: s };
  const m = s.match(new RegExp(`^(${N})\\s*,?\\s*(.*)$`));
  if (t.id === 'landmine' && /^(barra )?vac[ií]a$/i.test(s)) return { s: '', t: '0', v: 0, a: 'Barra vacía' };
  const bilPre = s.match(new RegExp(`^bil\\w*\\.?\\s*(${N})\\s*(kg)?$`, 'i'));
  if (bilPre && t.unit === 'kg') return { s: 'Bilateral', t: num(toN(bilPre[1])), v: toN(bilPre[1]) };
  if (!m) return text;
  const v = toN(m[1]);
  const rest = m[2].trim();
  const tag = norm(rest.replace(/[()]/g, ' '));
  const inner = rest.replace(/^\(|\)$/g, '').trim();
  const ok = (ser: string, a?: string): Mark => ({ s: ser, t: num(v), v, ...(a ? { a } : {}) });
  const kg = inner.match(new RegExp(`^(${N})\\s*(?:k[gb])?\\.?$`, 'i'));

  switch (t.id) {
    case 'chest-pass':
    case 'oh-throw': {
      const b = rest.match(new RegExp(`^m?\\s*\\((${N})\\s*(?:kg)?\\)$`, 'i'));
      if (b) return ok(`Balón de ${num(toN(b[1]))} kg`);
      return /^m?$/i.test(rest) ? ok('Balón sin apuntar') : text;
    }
    case 'swing':
      return rest.startsWith('(') && kg ? ok(`KB de ${num(toN(kg[1]))} kg`) : text;
    case 'chin-ups': {
      if (/^aust/.test(tag)) return ok('Dominada australiana');
      if (tag === 'trx') return ok('TRX');
      if (tag === 'remo') return ok('Remo');
      if (/^sin (gomas?|ayuda)$/.test(tag)) return ok('', 'Sin goma');
      if (tag === 'goma') return ok('', 'Con goma');
      const g = readGomas(inner);
      return g ? ok('', gomasText(g)) : text;
    }
    case 'flexiones':
      if (tag === 'suelo') return ok('', 'En el suelo');
      if (/^nivel \d+$/.test(tag)) return ok('', `Nivel ${tag.slice(6)}`);
      if (/^\(\d+\)$/.test(rest)) return ok('', `Nivel ${inner}`);
      { const l = inner.match(new RegExp(`^\\+?\\s*(${N})\\s*kg$`, 'i')); if (l) return ok('', `Con ${num(toN(l[1]))} kg de lastre`); }
      return text;
    case 'sentadilla':
      if (/^(db|kb|goblet|db goblet)$/.test(tag)) return ok('Goblet');
      break;
    case 'peso-muerto':
      if (tag === 'kb') return ok('KB');
      break;
    case 'tgu':
      if (/^press( hombro)?$/.test(tag)) return ok('Press hombro');
      if (tag === 'tgu') return ok('');
      break;
  }
  if (/^bil(ateral)?$/.test(tag) && t.unit === 'kg') return ok('Bilateral');
  const units: Record<string, RegExp> = { kg: /^(kg|db|kb)?$/, cal: /^(cal|cl)?$/, reps: /^(reps?)?$/, m: /^m?$/, cm: /^(cm)?$/ };
  return units[t.unit].test(tag) && !/\d/.test(rest) ? ok('') : text;
}

// Nombre de columna del Excel -> prueba. Ignora "máx" y el número de repeticiones.
const HEAD: [RegExp, string][] = [
  [/^chest pass/, 'chest-pass'], [/^oh throw/, 'oh-throw'], [/^squat box/, 'squat-box-jump'], [/^snatch/, 'snatch'], [/^cmj/, 'cmj'],
  [/^press banca 2db/, 'press-2db'], [/^sentadilla barra/, 'sentadilla'], [/^remo anillas/, 'remo-anillas'], [/^sldl/, 'sldl'], [/^chin ups/, 'chin-ups'],
  [/^sentadilla 1 pierna/, 'sentadilla-1p'], [/^hk landmine/, 'landmine'], [/^hip thrust/, 'hip-thrust'], [/^tgu/, 'tgu'], [/^peso muerto/, 'peso-muerto'],
  [/^flexiones/, 'flexiones'], [/^split squat/, 'split-squat'], [/^press banca barra/, 'press-barra'], [/^swing/, 'swing'], [/^remo 1db/, 'remo-1db'],
  [/^sentadilla zercher/, 'zercher'], [/air ?bike/, 'airbike'], [/ski ?erg/, 'skierg'], [/row ?erg/, 'rowerg'], [/bike ?erg/, 'bikerg'],
];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// Lee todas las hojas "Resultados …" del Excel de las Olimpiadas
export function readWorkbook(wb: ExcelJS.Workbook): HistFile {
  const out: HistFile = { editions: [], people: {} };
  const order: Record<string, number> = {};
  for (const ws of wb.worksheets) {
    const title = norm(ws.name).match(/^resultados (.+)$/)?.[1];
    if (!title) continue;
    const raw = ws.name.trim().replace(/^resultados\s+/i, '');
    const ed = { id: `h-${title.replace(/ /g, '-')}`, name: raw.charAt(0).toUpperCase() + raw.slice(1) };
    order[ed.id] = Number(title.match(/20\d\d/)?.[0] || 0) * 100 + MONTHS.findIndex((x) => title.includes(x)) + 1;
    const cols: Record<number, string> = {};
    let two = false;
    ws.getRow(1).eachCell((c, i) => {
      const h = norm(String(c.text || ''));
      if (i === 2 && h === 'apellidos') two = true;
      const hit = i > 1 && HEAD.find(([re]) => re.test(h));
      if (hit) cols[i] = hit[1];
    });
    if (!Object.keys(cols).length) continue;
    out.editions.push(ed);
    ws.eachRow((row, i) => {
      if (i === 1) return;
      const name = [row.getCell(1).text, two ? row.getCell(2).text : ''].join(' ').replace(/\s+/g, ' ').trim();
      const key = norm(name);
      if (!key) return;
      const marks: Record<string, Mark> = {};
      const seen: string[] = [];
      for (const [c, id] of Object.entries(cols)) {
        const mk = readCell(testById[id], row.getCell(Number(c)).value as any);
        if (mk) { marks[id] = mk; seen.push(mk.t); }
      }
      // Una fila con el mismo valor en todas las pruebas es un ejemplo, no una persona
      if (!seen.length || (seen.length > 20 && new Set(seen).size === 1)) return;
      const p = (out.people[key] ||= { name, marks: {} });
      p.marks[ed.id] = { ...p.marks[ed.id], ...marks };
    });
  }
  out.editions.sort((a, b) => order[a.id] - order[b.id]);
  return out;
}

/* ---------- Marcas apuntadas en la app ---------- */
export function fromResult(t: Test, r: Result): Mark | null {
  if (!hasValue(r)) return r.n ? { s: '', t: r.n } : null;
  const v = r.v!;
  const mk = (s: string, a?: string): Mark => ({ s, t: num(v), v, ...([a, r.n].filter(Boolean).length ? { a: [a, r.n].filter(Boolean).join('. ') } : {}) });
  if (t.kind === 'sides') return { s: '', t: String(display(t, { ...r, n: undefined })), ...(r.n ? { a: r.n } : {}) };
  if (t.id === 'chest-pass' || t.id === 'oh-throw') return mk(r.x !== undefined ? `Balón de ${num(r.x)} kg` : 'Balón sin apuntar');
  if (t.id === 'swing') return mk(r.x !== undefined ? `KB de ${num(r.x)} kg` : 'KB sin apuntar');
  if (t.id === 'flexiones') return mk('', r.x !== undefined ? `Nivel ${num(r.x)}` : 'En el suelo');
  if (t.id === 'chin-ups') {
    if (r.m === 'australiana') return mk('Dominada australiana');
    return mk('', r.m === 'goma' ? gomasText(r.g || '') || 'Con goma' : r.m === 'libre' ? 'Sin goma' : undefined);
  }
  if (t.id === 'sentadilla' && r.m === 'goblet') return mk('Goblet');
  if (t.id === 'peso-muerto' && r.m === 'kb') return mk('KB');
  if (t.id === 'tgu' && r.m === 'press') return mk('Press hombro');
  return mk('');
}

/* ---------- Reconocer a la persona ---------- */
// Une el nombre con los del Excel aunque falte o sobre un apellido. Si hay duda, no une nada.
export function matchNames(key: string, keys: string[]): string[] {
  const set = (k: string) => new Set(k.split(' '));
  const sub = (a: string, b: string) => { const B = set(b); return [...set(a)].every((x) => B.has(x)); };
  const near = (a: string, b: string) => a.split(' ')[0] === b.split(' ')[0] && (sub(a, b) || sub(b, a));
  if (key.split(' ').length < 2) return [];
  const exact = keys.filter((k) => k === key);
  const c = keys.filter((k) => k.split(' ').length > 1 && near(k, key));
  return c.every((a) => c.every((b) => a === b || near(a, b))) ? c : exact;
}

export type Profile = { editions: HistEdition[]; tests: Record<string, ({ ed: string } & Mark)[]> };
export function buildProfile(parts: { ed: HistEdition; marks: Record<string, Mark> }[]): Profile {
  const tests: Profile['tests'] = {};
  const editions: HistEdition[] = [];
  for (const { ed, marks } of parts) {
    if (!Object.keys(marks).length) continue;
    if (!editions.some((e) => e.id === ed.id)) editions.push(ed);
    for (const t of TESTS) if (marks[t.id]) (tests[t.id] ||= []).push({ ed: ed.id, ...marks[t.id] });
  }
  return { editions, tests };
}
