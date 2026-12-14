import ExcelJS from 'exceljs';
import { workbookToCsv } from './workbook-to-csv';

async function workbookBase64(
  rows: Array<Array<string | number | Date | null>>,
) {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Carga');
  rows.forEach((row) => worksheet.addRow(row));
  const bytes = await workbook.xlsx.writeBuffer();
  return Buffer.from(bytes).toString('base64');
}

describe('conversión de Excel para importaciones CSV existentes', () => {
  it('convierte la primera hoja visible en CSV con separador y escape seguros', async () => {
    const fileBase64 = await workbookBase64([
      ['NRC', 'Asignatura', 'Día', 'Bloque'],
      ['10001', 'Biología "Marina"', 'Lunes', 'A'],
    ]);

    await expect(workbookToCsv(fileBase64)).resolves.toBe(
      '"NRC";"Asignatura";"Día";"Bloque"\n"10001";"Biología ""Marina""";"Lunes";"A"',
    );
  });

  it('rechaza libros sin estructura de datos y celdas con fórmulas', async () => {
    await expect(workbookToCsv('bm90LWEtYm9vaw==')).rejects.toThrow(
      'No se pudo leer el archivo',
    );

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Carga');
    worksheet.addRow(['NRC']);
    worksheet.addRow([{ formula: '1+1', result: 2 }]);
    const bytes = await workbook.xlsx.writeBuffer();

    await expect(
      workbookToCsv(Buffer.from(bytes).toString('base64')),
    ).rejects.toThrow('reemplaza las fórmulas por sus valores');
  });
});
