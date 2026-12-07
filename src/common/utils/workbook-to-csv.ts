import { BadRequestException } from '@nestjs/common';
import ExcelJS from 'exceljs';

const MAX_WORKBOOK_BYTES = 12 * 1024 * 1024;
const MAX_WORKSHEET_ROWS = 5001;
const MAX_WORKSHEET_COLUMNS = 501;

function cellText(value: ExcelJS.CellValue | undefined, row: number): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'string' || typeof value === 'number')
    return String(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if ('formula' in value || 'sharedFormula' in value)
    throw new BadRequestException(
      `Fila ${row}: reemplaza las fórmulas por sus valores antes de importar`,
    );
  if ('richText' in value)
    return value.richText.map(({ text }) => text).join('');
  if ('text' in value) return value.text;
  throw new BadRequestException(
    `Fila ${row}: el archivo contiene un tipo de celda no compatible`,
  );
}

function csvCell(value: string, row: number): string {
  if (/[\r\n]/.test(value))
    throw new BadRequestException(
      `Fila ${row}: no se permiten saltos de línea dentro de una celda`,
    );
  return `"${value.replace(/"/g, '""')}"`;
}

export async function workbookToCsv(fileBase64: string): Promise<string> {
  const bytes = Buffer.from(fileBase64, 'base64');
  if (!bytes.length || bytes.length > MAX_WORKBOOK_BYTES)
    throw new BadRequestException(
      'El archivo Excel está vacío o supera el máximo de 12 MiB',
    );

  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(bytes as unknown as ArrayBuffer);
  } catch {
    throw new BadRequestException(
      'No se pudo leer el archivo. Selecciona un libro Excel .xlsx válido',
    );
  }

  const worksheet = workbook.worksheets.find(
    (item) => item.state === 'visible',
  );
  if (!worksheet || worksheet.rowCount < 2 || worksheet.columnCount < 1)
    throw new BadRequestException(
      'El libro debe incluir una primera hoja visible con encabezados y datos',
    );
  if (
    worksheet.rowCount > MAX_WORKSHEET_ROWS ||
    worksheet.columnCount > MAX_WORKSHEET_COLUMNS
  )
    throw new BadRequestException(
      'La primera hoja admite hasta 5000 filas y 500 columnas',
    );

  const rows: string[] = [];
  for (let rowNumber = 1; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    const cells = Array.from({ length: worksheet.columnCount }, (_, index) =>
      csvCell(cellText(row.getCell(index + 1).value, rowNumber), rowNumber),
    );
    rows.push(cells.join(';'));
  }

  return rows.join('\n');
}
