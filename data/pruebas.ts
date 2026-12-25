// PROGRAMACIÓN DE LAS OLIMPIADAS (abril 2026, hoja "Estructura abril 2026" del Drive).
// `n` es el número de la hoja impresa y también el orden de las columnas del Excel.

export type Test = {
  id: string;
  n: number;
  name: string;
  unit: 'kg' | 'reps' | 'm' | 'cm' | 'cal';
  kind?: 'sides' | 'jumps'; // sides: derecha e izquierda · jumps: media de 3 saltos
  max: number; // tope para detectar errores al escribir
  variants?: { id: string; label: string; excel: string }[];
  extra?: { label: string; unit: string; max: number };
  hint?: string;
};

export const TESTS: Test[] = [
  { id: 'chest-pass', n: 1, name: 'Chest pass máx distancia', unit: 'm', max: 20, extra: { label: 'Balón', unit: 'kg', max: 15 } },
  { id: 'oh-throw', n: 2, name: 'OH Throw máx distancia', unit: 'm', max: 25, extra: { label: 'Balón', unit: 'kg', max: 15 } },
  { id: 'squat-box-jump', n: 3, name: 'Squat box jump máx reps', unit: 'reps', max: 100 },
  { id: 'snatch', n: 4, name: 'Snatch 1DB x6', unit: 'kg', max: 80 },
  { id: 'cmj', n: 5, name: 'CMJ (media de 3 saltos)', unit: 'cm', kind: 'jumps', max: 100, hint: 'Apunta cada salto y la media se calcula sola.' },
  { id: 'press-2db', n: 6, name: 'Press banca 2DB x6', unit: 'kg', max: 80, hint: 'El peso de una mancuerna.' },
  { id: 'sentadilla', n: 7, name: 'Sentadilla barra o db goblet x6', unit: 'kg', max: 300, variants: [{ id: 'barra', label: 'Barra', excel: '' }, { id: 'goblet', label: 'Goblet', excel: 'goblet' }], hint: 'Con barra, apunta el total: los discos más la barra.' },
  { id: 'remo-anillas', n: 8, name: 'Remo anillas máx reps', unit: 'reps', max: 100 },
  { id: 'sldl', n: 9, name: 'SLDL 2DB/KB x6', unit: 'kg', max: 100, hint: 'El peso de una mancuerna o de una KB.' },
  { id: 'chin-ups', n: 10, name: 'Chin ups o dominada australiana máx reps', unit: 'reps', max: 100, variants: [{ id: 'libre', label: 'Sin goma', excel: '' }, { id: 'goma', label: 'Con goma', excel: 'goma' }, { id: 'australiana', label: 'Australiana', excel: 'australiana' }] },
  { id: 'sentadilla-1p', n: 11, name: 'Sentadilla 1 pierna máx reps', unit: 'reps', kind: 'sides', max: 100 },
  { id: 'landmine', n: 12, name: 'HK Landmine press uni x6', unit: 'kg', max: 100, hint: 'Solo el peso de los discos. Con la barra vacía, apunta 0.' },
  { id: 'hip-thrust', n: 13, name: 'Hip thrust unilateral x6', unit: 'kg', max: 200 },
  { id: 'tgu', n: 14, name: 'TGU x1 o HK press hombro uni 1DB x6', unit: 'kg', max: 80, variants: [{ id: 'tgu', label: 'TGU', excel: 'TGU' }, { id: 'press', label: 'Press hombro', excel: 'press hombro' }] },
  { id: 'peso-muerto', n: 15, name: 'Peso muerto barra o KB x6', unit: 'kg', max: 350, variants: [{ id: 'barra', label: 'Barra', excel: '' }, { id: 'kb', label: 'KB', excel: 'KB' }], hint: 'Con barra, apunta el total: los discos más la barra.' },
  { id: 'flexiones', n: 16, name: 'Flexiones máx reps', unit: 'reps', max: 150, extra: { label: 'Nivel', unit: '', max: 20 }, hint: 'Si las haces en el suelo, deja el nivel vacío.' },
  { id: 'split-squat', n: 17, name: 'Split squat 2DB suitcase x6', unit: 'kg', max: 100, hint: 'El peso de una mancuerna.' },
  { id: 'press-barra', n: 18, name: 'Press banca barra x6', unit: 'kg', max: 250, hint: 'El total: los discos más la barra.' },
  { id: 'swing', n: 19, name: 'Swing KB máx reps', unit: 'reps', max: 200, extra: { label: 'KB', unit: 'kg', max: 60 } },
  { id: 'remo-1db', n: 20, name: 'Remo 1DB x6', unit: 'kg', max: 100 },
  { id: 'zercher', n: 21, name: 'Sentadilla zercher x6', unit: 'kg', max: 250, hint: 'Con barra, apunta el total: los discos más la barra.' },
  { id: 'airbike', n: 22, name: "Máx calorías en 1' AIR BIKE", unit: 'cal', max: 100 },
  { id: 'skierg', n: 23, name: "Máx calorías en 1' SKIERG", unit: 'cal', max: 100 },
  { id: 'rowerg', n: 24, name: "Máx calorías en 1' ROWERG", unit: 'cal', max: 100 },
  { id: 'bikerg', n: 25, name: "Máx calorías en 1' BIKERG", unit: 'cal', max: 100 },
];

// Gomas de las dominadas. La letra es la que usáis en el Excel (VR, V2R, M…).
export const GOMAS = [
  { id: 'V', name: 'verde', plural: 'verdes' },
  { id: 'R', name: 'roja', plural: 'rojas' },
  { id: 'M', name: 'morada', plural: 'moradas' },
  { id: 'N', name: 'negra', plural: 'negras' },
];

export const testById = Object.fromEntries(TESTS.map((t) => [t.id, t])) as Record<string, Test>;

// Solo las pruebas que se apuntan. Un texto suelto saldría como ejercicio sin resultado.
export type Block = { title: string; format: string; items: ({ t: string } | string)[]; machine?: boolean };

const FUERZA = '3 series';
const RES = '3 rondas de 1 min de trabajo y 1 min de descanso: suave, moderada y prueba';

// En Resistencia cada persona elige la máquina que esté libre, una distinta cada día.
// El orden solo se usa para marcas guardadas sin día.
export const MACHINES = [
  { id: 'airbike', label: 'Air Bike' },
  { id: 'skierg', label: 'SkiErg' },
  { id: 'rowerg', label: 'RowErg' },
  { id: 'bikerg', label: 'BikeErg' },
];
export const isMachine = (id: string) => MACHINES.some((m) => m.id === id);

export const DAYS: Block[][] = [
  [
    { title: 'Potencia', format: '2 rondas', items: [{ t: 'chest-pass' }] },
    { title: 'Fuerza 1', format: FUERZA, items: [{ t: 'press-2db' }, { t: 'sentadilla' }] },
    { title: 'Fuerza 2', format: FUERZA, items: [{ t: 'remo-anillas' }, { t: 'sldl' }] },
    { title: 'Resistencia', format: RES, items: [], machine: true },
  ],
  [
    { title: 'Potencia', format: '2 rondas', items: [{ t: 'oh-throw' }, { t: 'squat-box-jump' }] },
    { title: 'Fuerza 1', format: FUERZA, items: [{ t: 'chin-ups' }, { t: 'sentadilla-1p' }] },
    { title: 'Fuerza 2', format: FUERZA, items: [{ t: 'landmine' }, { t: 'hip-thrust' }] },
    { title: 'Resistencia', format: RES, items: [], machine: true },
  ],
  [
    { title: 'Potencia', format: '2 rondas', items: [{ t: 'snatch' }] },
    { title: 'Fuerza 1', format: FUERZA, items: [{ t: 'tgu' }, { t: 'peso-muerto' }] },
    { title: 'Fuerza 2', format: FUERZA, items: [{ t: 'flexiones' }, { t: 'split-squat' }] },
    { title: 'Resistencia', format: RES, items: [], machine: true },
  ],
  [
    { title: 'Potencia', format: '2 rondas', items: [{ t: 'cmj' }] },
    { title: 'Fuerza 1', format: FUERZA, items: [{ t: 'press-barra' }, { t: 'swing' }] },
    { title: 'Fuerza 2', format: FUERZA, items: [{ t: 'remo-1db' }, { t: 'zercher' }] },
    { title: 'Resistencia', format: RES, items: [], machine: true },
  ],
];

// Pruebas fijas de cada día. Falta la máquina, que elige cada persona.
export const fixedTests = (d: number) =>
  DAYS[d].flatMap((b) => b.items.filter((i): i is { t: string } => typeof i !== 'string').map((i) => i.t));
export const daySize = (d: number) => fixedTests(d).length + (DAYS[d].some((b) => b.machine) ? 1 : 0);
