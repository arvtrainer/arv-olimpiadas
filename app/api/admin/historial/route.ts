import ExcelJS from 'exceljs';
import { AppError, handler, json, requireTrainer, saveHistory } from '@/lib/core';
import { readWorkbook } from '@/lib/historial';

export const runtime = 'nodejs';
export const maxDuration = 60;

export const POST = handler(async (req) => {
  await requireTrainer(req);
  const buf = await req.arrayBuffer();
  if (buf.byteLength > 4_000_000) throw new AppError('El archivo pesa demasiado. Tiene que ser el Excel de las Olimpiadas.');
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buf);
  } catch {
    throw new AppError('No se puede leer ese archivo. Descárgalo del Drive como Microsoft Excel (.xlsx).');
  }
  const h = readWorkbook(wb);
  const people = Object.keys(h.people).length;
  if (!people) throw new AppError('No hay hojas que empiecen por «Resultados» con marcas. El historial no ha cambiado.');
  await saveHistory(h);
  return json({ people, editions: h.editions.map((e) => e.name) });
});
