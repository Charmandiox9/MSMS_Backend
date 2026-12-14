import ExcelJS from 'exceljs';

export interface ExcelExportColumn {
  key: string;
  label: string;
}

export type ExcelExportRow = Record<string, string | number | null | undefined>;

export async function createXlsxWorkbook(
  worksheetName: string,
  columns: ExcelExportColumn[],
  rows: ExcelExportRow[],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet(worksheetName);
  worksheet.addRow(columns.map(({ label }) => label));
  worksheet.getRow(1).font = { bold: true };
  worksheet.views = [{ state: 'frozen', ySplit: 1 }];
  worksheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: columns.length },
  };
  worksheet.columns = columns.map(({ key, label }) => ({
    key,
    width: Math.max(14, Math.min(48, label.length + 2)),
  }));
  worksheet.addRows(
    rows.map((row) => columns.map(({ key }) => row[key] ?? null)),
  );

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
