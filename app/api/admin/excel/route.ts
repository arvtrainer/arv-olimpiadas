import ExcelJS from 'exceljs';
import { allResults, allUsers, AppError, getConfig, handler, requireTrainer } from '@/lib/core';
import { DAYS, TESTS } from '@/data/pruebas';
import { display, hasValue, testsOf } from '@/lib/resultado';

export const runtime = 'nodejs';

const head = (ws: ExcelJS.Worksheet, height: number) => {
  const r = ws.getRow(1);
  r.height = height;
  r.eachCell((c) => {
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1C51A6' } };
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  });
};

export const GET = handler(async (req) => {
  await requireTrainer(req);
  const c = await getConfig();
  const want = new URL(req.url).searchParams.get('ed');
  const ed = want ? [c.current, ...c.past].find((e) => e.id === want) : c.current;
  if (!ed) throw new AppError('Esa edición no existe.', 404);
  const [users, res] = await Promise.all([allUsers(), allResults(ed.id)]);
  const people = users.filter((u) => Object.values(res[u.id] || {}).some((r) => hasValue(r) || r.n)).sort((a, b) => a.name.localeCompare(b.name, 'es'));

  const wb = new ExcelJS.Workbook();

  // Hoja 1: mismo formato que "Resultados abril 2026", para poder volver a cargarla en el historial
  const ws = wb.addWorksheet(`Resultados ${ed.name.replace(/[*?:\\/[\]']/g, ' ').trim()}`.slice(0, 31).trim(), { views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }] });
  ws.columns = [{ header: 'NOMBRE Y APELLIDOS', width: 30 }, ...TESTS.map((t) => ({ header: t.name, width: 17 }))];
  for (const u of people) {
    const row = ws.addRow([u.name, ...TESTS.map((t) => display(t, res[u.id][t.id]) || (hasValue(res[u.id][t.id]) ? 0 : null))]);
    TESTS.forEach((t, i) => {
      const cell = row.getCell(i + 2);
      cell.alignment = { horizontal: 'center' };
      const note = res[u.id][t.id]?.n;
      if (note) {
        cell.note = note;
        if (cell.value === null) cell.value = note;
      }
    });
  }
  head(ws, 48);
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: TESTS.length + 1 } };

  // Hoja 2: un resultado por fila, con cada dato en su columna, para filtrar y calcular
  const wd = wb.addWorksheet('Detalle', { views: [{ state: 'frozen', ySplit: 1 }] });
  wd.columns = [
    { header: 'Nombre y apellidos', width: 30 }, { header: 'Día', width: 12 }, { header: 'Nº', width: 6 },
    { header: 'Prueba', width: 40 }, { header: 'Resultado', width: 11 }, { header: 'Derecha', width: 10 },
    { header: 'Izquierda', width: 10 }, { header: 'Unidad', width: 9 }, { header: 'Variante', width: 15 },
    { header: 'Balón, KB o nivel', width: 17 }, { header: 'Nota', width: 40 },
  ];
  for (const u of people)
    DAYS.forEach((_, d) =>
      testsOf(d, res[u.id]).forEach((id) => {
        const t = TESTS.find((x) => x.id === id)!;
        const r = res[u.id][id];
        if (!r || (!hasValue(r) && !r.n)) return;
        wd.addRow([u.name, ed.days[d], t.n, t.name, r.v ?? null, r.r ?? null, r.l ?? null, t.unit,
          t.variants?.find((v) => v.id === r.m)?.label ?? null, r.x ?? null, r.n ?? null]);
      })
    );
  head(wd, 24);
  wd.autoFilter = { from: 'A1', to: 'K1' };

  const buf = await wb.xlsx.writeBuffer();
  const file = ed.name.normalize('NFD').replace(/[^\w ]/g, '').trim().replace(/\s+/g, '-').toLowerCase() || ed.id;
  return new Response(buf as ArrayBuffer, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="olimpiadas-arv-${file}.xlsx"`,
      'Cache-Control': 'no-store',
    },
  });
});
