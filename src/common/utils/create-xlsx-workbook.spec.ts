import ExcelJS from 'exceljs';
import { createXlsxWorkbook } from './create-xlsx-workbook';

describe('creación de libros Excel para informes', () => {
  it('genera cabeceras, filas y valores como texto sin interpretar fórmulas', async () => {
    const bytes = await createXlsxWorkbook(
      'Reporte',
      [
        { key: 'name', label: 'Nombre' },
        { key: 'value', label: 'Valor' },
      ],
      [{ name: '=SUM(1,1)', value: 2 }],
    );
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(bytes as unknown as ArrayBuffer);
    const worksheet = workbook.getWorksheet('Reporte');

    expect(worksheet?.getRow(1).values).toEqual([undefined, 'Nombre', 'Valor']);
    expect(worksheet?.getCell('A2').value).toBe('=SUM(1,1)');
    expect(worksheet?.getCell('B2').value).toBe(2);
  });
});
