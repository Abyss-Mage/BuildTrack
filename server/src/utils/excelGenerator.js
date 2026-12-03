import ExcelJS from 'exceljs';
import { excelHeader } from './branding.js';

export async function generateExpenseExcelReport(expenses, metadata = {}) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Construction Expense Platform';
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet('Expense Report', {
    views: [{ showGridLines: true }],
  });

  const meta = excelHeader(workbook, worksheet, 'CONSTRUCTION EXPENSE REPORT', 12);

  // Metadata block
  worksheet.getCell(`A${meta}`).value = 'Generated:';
  worksheet.getCell(`B${meta}`).value = new Date().toLocaleString('en-IN');
  worksheet.getCell(`D${meta}`).value = 'Project:';
  worksheet.getCell(`E${meta}`).value = metadata.projectName || 'All Projects';
  worksheet.getCell(`G${meta}`).value = 'Status:';
  worksheet.getCell(`H${meta}`).value = metadata.status || 'All Statuses';

  // Table Column Headers
  const headerRow = worksheet.getRow(meta + 2);
  headerRow.values = [
    'Ref No',
    'Date',
    'Project Code',
    'Project Name',
    'Category',
    'Title / Description',
    'Vendor',
    'Payment Method',
    'Status',
    'Approved By',
    'Disbursed By / UTR',
    'Amount (INR)',
  ];

  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1E293B' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  // Data rows
  let rowIdx = meta + 3;
  let totalAmount = 0;

  expenses.forEach((item) => {
    const row = worksheet.getRow(rowIdx);
    const approvedInfo = item.approver_name
      ? `${item.approver_name} (${item.approver_role || 'Approver'})`
      : '-';
    const disbursedInfo = item.processor_name
      ? `${item.processor_name} ${item.payment_reference ? `[UTR: ${item.payment_reference}]` : ''}`
      : item.payment_reference ? `[Ref: ${item.payment_reference}]` : '-';

    row.values = [
      item.reference_no,
      item.expense_date,
      item.project_code || '',
      item.project_name || '',
      item.category_name || '',
      item.title,
      item.vendor_name || '-',
      (item.payment_method || '').toUpperCase(),
      (item.status || '').toUpperCase(),
      approvedInfo,
      disbursedInfo,
      Number(item.amount),
    ];

    // Format currency cell
    const amountCell = row.getCell(12);
    amountCell.numFmt = '₹ #,##0.00';
    amountCell.alignment = { horizontal: 'right' };

    if (['approved', 'processed'].includes(item.status)) totalAmount += Number(item.amount);
    rowIdx++;
  });

  // Summary Row
  const totalRow = worksheet.getRow(rowIdx + 1);
  totalRow.getCell(11).value = 'TOTAL (APPROVED + PAID):';
  totalRow.getCell(11).font = { name: 'Arial', size: 11, bold: true };
  totalRow.getCell(11).alignment = { horizontal: 'right' };

  const totalAmountCell = totalRow.getCell(12);
  totalAmountCell.value = totalAmount;
  totalAmountCell.numFmt = '₹ #,##0.00';
  totalAmountCell.font = { name: 'Arial', size: 11, bold: true };
  totalAmountCell.alignment = { horizontal: 'right' };
  totalRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFE2E8F0' },
  };

  // Set column widths
  worksheet.columns = [
    { width: 18 }, // Ref No
    { width: 14 }, // Date
    { width: 16 }, // Project Code
    { width: 28 }, // Project Name
    { width: 25 }, // Category
    { width: 35 }, // Title
    { width: 22 }, // Vendor
    { width: 18 }, // Payment Method
    { width: 14 }, // Status
    { width: 25 }, // Approved By
    { width: 25 }, // Disbursed By / UTR
    { width: 20 }, // Amount
  ];

  return workbook.xlsx.writeBuffer();
}
