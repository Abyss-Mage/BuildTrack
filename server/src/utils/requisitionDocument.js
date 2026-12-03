import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { COMPANY, COMPANY_CONTACT } from '../config/company.js';

/**
 * One purchase requisition on the company's own PR format (server/src/templates/purchase-requisition.xlsx).
 * Excel: the template itself, filled in, so its logo, fonts, colours and borders stay exactly as sent.
 * PDF: the same grid redrawn: same columns, widths, colours and sections.
 */

// Template layout: 14 item rows from row 11; justification, sign-offs and footer follow
const FIRST_ITEM_ROW = 11;
const ITEM_SLOTS = 14;
const ITEM_KEYS = ['sr_no', 'item', 'description', 'unit', 'quantity', 'required_date', 'vendor', 'rate', 'amount', 'remarks'];
const ITEM_HEADERS = ['Sr. No', 'Item Description', 'Specification', 'Unit', 'Qty', 'Required Date', 'Vendor', 'Rate', 'Amount', 'Remarks'];
const COLUMN_WIDTHS = [5.27, 28, 18, 8.82, 8.91, 12.73, 18, 12.63, 9.18, 14]; // the template's, in Excel characters
const MONEY_COLUMNS = new Set(['rate', 'amount']);
const SIGN_OFFS = [
  ['requested_by', 'Requested By'],
  ['verified_by', 'Verified by'],
  ['purchase_by', 'Purchase'],
  ['accounts_by', 'Accounts'],
  ['approved_by', 'Approved By'],
];

const totalOf = (pr) => pr.items.reduce((sum, i) => sum + Number(i.amount || 0), 0);
const signerText = (pr, key) => [pr[`${key}_name`], pr[`${key}_at`] && `Signed ${String(pr[`${key}_at`]).slice(0, 16)}`].filter(Boolean).join('\n');
const leftFields = (pr) => [
  `Document No. ${pr.document_no}`,
  `PR No. ${pr.pr_no}`,
  `Department: ${pr.department || ''}`,
  `Requested By: ${pr.requested_by_name || ''}`,
  'Total Cost:',
];
const projectName = (pr) => [`[${pr.project_code}] ${pr.project_name}`, pr.site_description].filter(Boolean).join(' - ');

export async function requisitionToExcel(pr) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(COMPANY.prTemplatePath);
  const sheet = workbook.worksheets[0];
  const excelDate = (value) => (value ? new Date(`${value}T00:00:00Z`) : null);

  // More items than the template has rows: copy its last blank item row; merged areas below move down with it
  const extra = Math.max(0, pr.items.length - ITEM_SLOTS);
  if (extra) sheet.duplicateRow(FIRST_ITEM_ROW + ITEM_SLOTS - 1, extra, true);

  leftFields(pr).forEach((text, i) => { sheet.getCell(`B${5 + i}`).value = text; });
  sheet.getCell('C9').value = totalOf(pr);
  sheet.getCell('C9').numFmt = '#,##0.00';
  sheet.getCell('G5').value = excelDate(pr.pr_date);
  sheet.getCell('G6').value = projectName(pr);
  sheet.getCell('G7').value = excelDate(pr.required_date);
  sheet.getCell('G8').value = pr.priority;

  for (let i = 0; i < ITEM_SLOTS + extra; i++) {
    const item = pr.items[i];
    ITEM_KEYS.forEach((key, c) => {
      const cell = sheet.getCell(FIRST_ITEM_ROW + i, c + 1);
      if (!item) cell.value = null;
      else if (key === 'required_date') cell.value = excelDate(item.required_date);
      else if (MONEY_COLUMNS.has(key)) {
        cell.value = item[key] === null ? null : Number(item[key]);
        cell.numFmt = '#,##0.00';
      } else cell.value = item[key] ?? null;
    });
  }

  const justificationRow = FIRST_ITEM_ROW + ITEM_SLOTS + extra + 1;
  sheet.getCell(`A${justificationRow}`).value = pr.justification || null;
  sheet.getCell(`A${justificationRow}`).alignment = { vertical: 'top', horizontal: 'left', wrapText: true };
  SIGN_OFFS.forEach(([key], i) => {
    const cell = sheet.getCell(justificationRow + 4, i * 2 + 1);
    cell.value = signerText(pr, key) || null;
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  });
  return workbook.xlsx.writeBuffer();
}

export function requisitionToPdf(pr) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 20, size: 'A4', layout: 'landscape' });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const NAVY = '#1f4e78';
    const LIGHT_BLUE = '#d9eaf7';
    const GREY = '#f2f2f2';
    const left = 20;
    const width = doc.page.width - 40;
    const bottom = doc.page.height - 20;
    const unit = width / COLUMN_WIDTHS.reduce((a, b) => a + b, 0);
    const widths = COLUMN_WIDTHS.map((w) => w * unit);
    const colX = (c) => left + widths.slice(0, c).reduce((a, b) => a + b, 0);
    const span = (from, to) => widths.slice(from, to + 1).reduce((a, b) => a + b, 0);
    // Helvetica has no rupee glyph
    const money = (n) => (n === null || n === undefined ? '' : Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    const date = (v) => (v ? `${v.slice(8, 10)}-${v.slice(5, 7)}-${v.slice(0, 4)}` : '');
    const cell = (text, x, y, w, h, { bold = false, align = 'left', fill = null, color = '#000000', size = 9, border = true, valign = 'top' } = {}) => {
      if (fill) doc.rect(x, y, w, h).fill(fill);
      if (border) doc.rect(x, y, w, h).lineWidth(0.5).strokeColor('#000000').stroke();
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(size).fillColor(color);
      const textHeight = doc.heightOfString(String(text ?? ''), { width: w - 6 });
      const top = valign === 'middle' ? y + Math.max(2, (h - textHeight) / 2) : y + 3;
      doc.text(String(text ?? ''), x + 3, top, { width: w - 6, height: h - 4, align, ellipsis: true });
    };

    // Letterhead: logo and tagline on the left, name, navy PR band and contact details centred
    let y = 20;
    doc.image(COMPANY.logoPath, left + 4, y, { height: 58 });
    cell('THE TURBAN TURBINE PEOPLE', left, y + 62, span(0, 1), 10, { size: 6, border: false });
    cell(COMPANY.legalName, colX(1), y + 2, span(1, 9), 22, { bold: true, size: 18, align: 'center', border: false });
    cell('PURCHASE REQUISITION (PR)', colX(2), y + 25, span(2, 7), 18, { bold: true, size: 14, align: 'center', fill: NAVY, color: '#ffffff', border: false });
    cell(`${COMPANY_CONTACT}\nAddress: ${COMPANY.address}`, colX(2), y + 46, span(2, 9), 28, { size: 9, align: 'center', border: false, valign: 'middle' });
    y += 80;

    // Header fields: the left block runs rows 5-9, the right block rows 4-8, as in the template
    const row = 14;
    cell('Revision', colX(5), y, widths[5], row, { bold: true });
    cell('0', colX(6), y, widths[6], row, { fill: GREY });
    const right = [['PR Date', date(pr.pr_date)], ['Project / Site', projectName(pr)], ['Required Date', date(pr.required_date)], ['Priority', pr.priority]];
    leftFields(pr).forEach((text, i) => {
      const ry = y + (i + 1) * row;
      cell(text, colX(1), ry, widths[1], row, { bold: true });
      if (i === 4) cell(money(totalOf(pr)), colX(2), ry, widths[2], row, { bold: true, border: false });
      if (right[i]) {
        cell(right[i][0], colX(5), ry, widths[5], row, { bold: true });
        cell(right[i][1], colX(6), ry, span(6, 9), row, { fill: i % 2 ? GREY : null });
      }
    });
    y += 6 * row + 4;

    const drawItemHeader = () => {
      ITEM_HEADERS.forEach((h, c) => cell(h, colX(c), y, widths[c], 22, { bold: true, size: 8, fill: LIGHT_BLUE, align: 'center', valign: 'middle' }));
      y += 22;
    };
    drawItemHeader();
    const rows = Math.max(ITEM_SLOTS, pr.items.length);
    for (let i = 0; i < rows; i++) {
      if (y + row > bottom) {
        doc.addPage();
        y = 20;
        drawItemHeader();
      }
      const item = pr.items[i] || {};
      ITEM_KEYS.forEach((key, c) => {
        const value = key === 'required_date' ? date(item[key]) : MONEY_COLUMNS.has(key) ? money(item[key]) : item[key];
        cell(value, colX(c), y, widths[c], row, { align: key === 'quantity' ? 'center' : MONEY_COLUMNS.has(key) ? 'right' : 'left' });
      });
      y += row;
    }
    y += 6;

    // Justification, sign-offs and footer stay together
    if (y + 150 > bottom) {
      doc.addPage();
      y = 20;
    }
    cell('JUSTIFICATION / PURPOSE OF PURCHASE', left, y, width, row, { bold: true, fill: NAVY, color: '#ffffff', align: 'center', border: false });
    cell(pr.justification, left, y + row, width, 40);
    y += row + 54;
    SIGN_OFFS.forEach(([key, label], i) => {
      const x = colX(i * 2);
      const w = span(i * 2, i * 2 + 1);
      cell(label, x, y, w, row, { bold: true, fill: LIGHT_BLUE, align: 'center', border: false });
      cell(signerText(pr, key), x, y + row, w, 46, { align: 'center', valign: 'middle' });
    });
    y += row + 46 + 8;
    cell(`${COMPANY.legalName} | GST: ${COMPANY.gst} | ${COMPANY.phone} | ${COMPANY.email} | ${COMPANY.website}`, left, y, width, row, {
      bold: true, fill: NAVY, color: '#ffffff', align: 'center', border: false,
    });
    doc.end();
  });
}
