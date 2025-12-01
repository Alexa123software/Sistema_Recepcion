// src/utils/exportRegistrosExcel.js
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';

export async function InformeExcel(registros, config) {
  if (!registros || registros.length === 0) {
    return { error: 'No hay registros para descargar' };
  }

  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Registros');

  const title = config?.titulo || 'Informe de registros';
  const now = new Date();
  const formattedDate = now.toLocaleString('es-CO', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
  const fileDate = now.toISOString().slice(0, 10);

  // Encabezado
  worksheet.mergeCells(1, 1, 1, config.columnas.length);
  worksheet.mergeCells(2, 1, 2, config.columnas.length);
  worksheet.getCell('A1').value = title;
  worksheet.getCell('A2').value = `Fecha de descarga: ${formattedDate}`;

  const headerStyle = {
    font: { bold: true, size: 14 },
    alignment: { vertical: 'middle', horizontal: 'center' },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'B7DEE8' } }
  };

  worksheet.getCell('A1').style = headerStyle;
  worksheet.getCell('A2').style = headerStyle;

  // Espacio
  worksheet.addRow([]);

  // Cabecera de la tabla
  const headerRow = worksheet.addRow(config.columnas.map(c => c.header));
  headerRow.eachCell(cell => {
    cell.font = { bold: true };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'BDD7EE' } };
    cell.border = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'thin' },
      right: { style: 'thin' }
    };
  });

  // Datos
  registros.forEach(r => {
    worksheet.addRow(config.columnas.map(c => {
      let valor = r[c.key] || '';
      // Si es fecha
      if (c.tipo === 'fecha' && valor) {
        valor = new Date(valor).toLocaleString('es-CO', { timeZone: 'America/Bogota' });
      }
      return valor;
    }));
  });

  // Ancho de columnas
  worksheet.columns = config.columnas.map(c => ({ width: c.width || 20 }));

  // Generar archivo
  const buffer = await workbook.xlsx.writeBuffer();
  saveAs(new Blob([buffer]), `${config.nombreArchivo || 'informe'}-${fileDate}.xlsx`);

  return { success: true };
}
