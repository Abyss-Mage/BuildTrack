import PDFDocument from 'pdfkit';
import { pdfHeader } from './branding.js';

/**
 * Generate formatted PDF report of expenses
 */
export function generateExpensePdfReport(expenses, metadata = {}) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 40, size: 'A4' });
      const buffers = [];

      doc.on('data', (data) => buffers.push(data));
      doc.on('end', () => resolve(Buffer.concat(buffers)));

      // Primary header
      pdfHeader(doc, 'CONSTRUCTION EXPENSE REPORT');

      // Meta info bar
      doc.rect(40, doc.y, 515, 45).fill('#f8fafc');
      const startY = doc.y + 8;
      doc.fillColor('#334155').fontSize(9);
      doc.text(`Generated On: ${new Date().toLocaleDateString('en-IN')}`, 50, startY);
      doc.text(`Project Filter: ${metadata.projectName || 'All Projects'}`, 220, startY);
      doc.text(`Total Records: ${expenses.length}`, 400, startY);

      doc.text(`Category: ${metadata.categoryName || 'All Categories'}`, 50, startY + 16);
      doc.text(`Status: ${metadata.status || 'All Statuses'}`, 220, startY + 16);
      doc.text(`Date Range: ${metadata.dateRange || 'All Time'}`, 400, startY + 16);

      doc.y = startY + 36;
      doc.moveDown(1);

      // Table Header
      const tableTop = doc.y;
      doc.rect(40, tableTop, 515, 22).fill('#0f172a');
      doc.fillColor('#ffffff').fontSize(9).font('Helvetica-Bold');
      doc.text('Ref No', 45, tableTop + 6, { width: 75 });
      doc.text('Date', 125, tableTop + 6, { width: 60 });
      doc.text('Project', 190, tableTop + 6, { width: 95 });
      doc.text('Category', 290, tableTop + 6, { width: 90 });
      doc.text('Approved By', 385, tableTop + 6, { width: 85 });
      doc.text('Amount (INR)', 475, tableTop + 6, { width: 75, align: 'right' });

      doc.font('Helvetica');
      let currentY = tableTop + 24;
      let totalAmount = 0;

      expenses.forEach((item, index) => {
        // Page break if near bottom
        if (currentY > 740) {
          doc.addPage();
          currentY = 40;
        }

        const isEven = index % 2 === 0;
        if (isEven) {
          doc.rect(40, currentY, 515, 20).fill('#f1f5f9');
        }

        const approverDisplay = item.approver_name
          ? item.approver_name
          : item.status === 'pending'
          ? 'Pending'
          : '-';

        doc.fillColor('#1e293b').fontSize(8);
        doc.text(item.reference_no, 45, currentY + 5, { width: 75 });
        doc.text(item.expense_date, 125, currentY + 5, { width: 60 });
        doc.text(item.project_name || '-', 190, currentY + 5, { width: 90, ellipsis: true });
        doc.text(item.category_name || '-', 290, currentY + 5, { width: 85, ellipsis: true });
        doc.text(approverDisplay, 385, currentY + 5, { width: 85, ellipsis: true });

        const formattedAmt = Number(item.amount).toLocaleString('en-IN', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
        doc.text(`Rs.${formattedAmt}`, 475, currentY + 5, { width: 75, align: 'right' });

        if (['approved', 'processed'].includes(item.status)) totalAmount += Number(item.amount);
        currentY += 20;
      });

      // Total summary footer row
      doc.moveDown(0.5);
      doc.rect(40, currentY + 4, 515, 24).fill('#e2e8f0');
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(10);
      doc.text('Total Approved + Paid:', 320, currentY + 10);
      const totalFormatted = totalAmount.toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      doc.text(`Rs.${totalFormatted}`, 460, currentY + 10, { width: 90, align: 'right' });

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Generate Project P&L PDF Report
 */
export function generateProjectPlPdf(project, breakdown = []) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 40, size: 'A4' });
      const buffers = [];

      doc.on('data', (data) => buffers.push(data));
      doc.on('end', () => resolve(Buffer.concat(buffers)));

      pdfHeader(doc, 'PROJECT P&L & BUDGET AUDIT', `Project: ${project.name} (${project.code})`);

      // Metric Summary Cards
      const spent = Number(project.total_spent || 0);
      const budget = Number(project.total_budget || 0);
      const remaining = budget - spent;
      const utilization = budget > 0 ? Math.round((spent / budget) * 100) : 0;

      doc.rect(40, doc.y, 515, 60).fill('#f8fafc');
      const cardY = doc.y + 12;

      doc.fillColor('#64748b').fontSize(8);
      doc.text('TOTAL ALLOCATED BUDGET', 55, cardY);
      doc.text('TOTAL APPROVED EXPENDITURE', 205, cardY);
      doc.text('REMAINING BUDGET BALANCE', 375, cardY);

      doc.fillColor('#0f172a').fontSize(14).font('Helvetica-Bold');
      doc.text(`Rs.${budget.toLocaleString('en-IN')}`, 55, cardY + 16);
      doc.text(`Rs.${spent.toLocaleString('en-IN')} (${utilization}%)`, 205, cardY + 16);
      doc.fillColor(remaining < 0 ? '#ef4444' : '#10b981');
      doc.text(`Rs.${remaining.toLocaleString('en-IN')}`, 375, cardY + 16);

      doc.font('Helvetica');
      doc.y = cardY + 60;
      doc.moveDown(1);

      // Category breakdown section
      doc.fillColor('#0f172a').fontSize(12).font('Helvetica-Bold').text('Category-wise Expenditure Breakdown', 40);
      doc.moveDown(0.5);

      const tableTop = doc.y;
      doc.rect(40, tableTop, 515, 20).fill('#0f172a');
      doc.fillColor('#ffffff').fontSize(9).font('Helvetica-Bold');
      doc.text('Category', 50, tableTop + 5, { width: 220 });
      doc.text('Vouchers Count', 280, tableTop + 5, { width: 100, align: 'center' });
      doc.text('Total Spent (INR)', 400, tableTop + 5, { width: 145, align: 'right' });

      doc.font('Helvetica');
      let curY = tableTop + 22;

      breakdown.forEach((item, idx) => {
        if (curY > 740) {
          doc.addPage();
          curY = 40;
        }

        if (idx % 2 === 0) {
          doc.rect(40, curY, 515, 20).fill('#f1f5f9');
        }

        doc.fillColor('#1e293b').fontSize(8.5);
        doc.text(item.category_name, 50, curY + 5, { width: 220 });
        doc.text(String(item.expense_count), 280, curY + 5, { width: 100, align: 'center' });
        doc.text(`Rs.${Number(item.total_spent).toLocaleString('en-IN')}`, 400, curY + 5, {
          width: 145,
          align: 'right',
        });
        curY += 20;
      });

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
