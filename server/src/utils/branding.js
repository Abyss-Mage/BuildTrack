import { COMPANY, COMPANY_CONTACT } from '../config/company.js';

/**
 * Company letterhead for generated documents: logo, company name, GST number and the document title.
 * pdfHeader leaves doc.y just below the header; excelHeader fills the sheet's first rows and
 * returns the first free row number.
 */

export function pdfHeader(doc, title, subtitle) {
  const left = doc.page.margins.left;
  const top = doc.page.margins.top;
  const width = doc.page.width - left - doc.page.margins.right;

  doc.image(COMPANY.pdfLogoPath, left, top, { height: 44 });
  const textX = left + 60;
  doc.font('Helvetica-Bold').fontSize(14).fillColor('#0f172a').text(COMPANY.name, textX, top + 4, { lineBreak: false });
  doc.font('Helvetica').fontSize(8).fillColor('#64748b').text(COMPANY_CONTACT, textX, top + 22, { lineBreak: false });
  doc.text(COMPANY.address, textX, top + 32, { lineBreak: false });

  doc.font('Helvetica-Bold').fontSize(12).fillColor('#0f172a').text(title, left, top + 50, { width, align: 'right', lineBreak: false });
  if (subtitle) {
    doc.font('Helvetica').fontSize(8).fillColor('#64748b').text(subtitle, left, top + 66, { width, align: 'right', lineBreak: false });
  }
  const lineY = top + (subtitle ? 80 : 68);
  doc.moveTo(left, lineY).lineTo(left + width, lineY).lineWidth(1).strokeColor('#cbd5e1').stroke();
  doc.x = left;
  doc.y = lineY + 10;
  doc.font('Helvetica').fillColor('#0f172a');
}

export function excelHeader(workbook, sheet, title, lastColumn, subtitle) {
  const logo = workbook.addImage({ filename: COMPANY.logoPath, extension: 'png' });
  sheet.addImage(logo, { tl: { col: 0, row: 0 }, ext: { width: 64, height: 55 } });

  const lines = [
    [COMPANY.name, { bold: true, size: 14 }],
    [`${COMPANY_CONTACT}  |  ${COMPANY.address}`, { size: 9, color: { argb: 'FF64748B' } }],
    [title, { bold: true, size: 12 }],
    [subtitle || '', { size: 9, color: { argb: 'FF64748B' } }],
  ];
  lines.forEach(([text, font], i) => {
    const row = i + 1;
    // Column A holds the logo, so the text starts in column B
    sheet.mergeCells(row, 2, row, Math.max(lastColumn, 2));
    const cell = sheet.getCell(row, 2);
    cell.value = text;
    cell.font = { name: 'Arial', ...font };
  });
  sheet.getColumn(1).width = Math.max(sheet.getColumn(1).width || 0, 11);
  return lines.length + 2;
}
