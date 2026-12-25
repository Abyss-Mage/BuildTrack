import { WageSheetsRepository } from './wageSheets.repository.js';
import { ApiError } from '../../utils/ApiError.js';
import { parseWageSheet } from '../../utils/wageSheetParser.js';
import { cleanPhoneNumber, sendWhatsAppTemplate, whatsappConfigured } from '../../utils/whatsapp.js';

// Sheets being sent right now.
// shortcut: kept in this process's memory, move to the database if the app ever runs as several processes
const sending = new Set();

const nameKey = (name, father) => `${name}|${father}`.toLowerCase();

function totalsOf(rows) {
  const net = rows.reduce((sum, r) => sum + Number(r.net_payable), 0);
  const paid = rows.reduce((sum, r) => sum + Number(r.paid), 0);
  return { employees: rows.length, net, paid, balance: Number((net - paid).toFixed(2)) };
}

const amount = (value) => Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** {{1}} to {{7}} of the approved wage_details template; the count and order must match it (see README). */
const templateValues = (row) => [
  row.employee_name,
  `${row.start_date} to ${row.end_date}`,
  Number(row.days_present),
  amount(row.rate),
  amount(Number(row.total_salary) + Number(row.ta_up) + Number(row.ta_down)),
  amount(Number(row.salary_advance) + Number(row.pf_deduction)),
  amount(row.net_payable),
];

export class WageSheetsService {
  static async getSheets(filters) {
    const sheets = await WageSheetsRepository.findSheets(filters);
    return sheets.map((sheet) => ({ ...sheet, whatsapp_sending: sending.has(sheet.id) }));
  }

  static async getRows(filters) {
    const rows = await WageSheetsRepository.findRows(filters);
    return { rows, totals: totalsOf(rows) };
  }

  static async importSheet(file, meta, user) {
    if (!file) throw ApiError.badRequest('Choose the Excel wage sheet to upload.');
    if (meta.start_date > meta.end_date) throw ApiError.badRequest('Period start cannot be after period end.');

    const { rows } = await parseWageSheet(file.buffer);

    const overlap = await WageSheetsRepository.findOverlappingSheet(meta.project_id, meta.start_date, meta.end_date);
    if (overlap) {
      throw ApiError.conflict(
        `This site already has a wage sheet for ${overlap.start_date} to ${overlap.end_date}. Delete it first to upload a corrected one.`
      );
    }

    const employeeRows = await this.matchEmployees(rows);
    const sheetId = await WageSheetsRepository.createSheet(meta, file.originalname, user.id);
    try {
      await WageSheetsRepository.insertRows(sheetId, employeeRows);
    } catch (err) {
      await WageSheetsRepository.deleteSheet(sheetId);
      throw err;
    }

    return { sheetId, ...totalsOf(employeeRows) };
  }

  /** The same person across uploads is one employee, matched by UAN, else by name and father's name. */
  static async matchEmployees(rows) {
    const known = await WageSheetsRepository.findAllEmployees();
    const byUan = new Map(known.filter((e) => e.uan).map((e) => [e.uan, e.id]));
    const byName = new Map(known.map((e) => [nameKey(e.name, e.father_name), e.id]));

    const matched = [];
    for (const row of rows) {
      const key = nameKey(row.name, row.father_name);
      let employeeId = (row.uan && byUan.get(row.uan)) || byName.get(key);
      if (employeeId) {
        await WageSheetsRepository.updateEmployeeDetails(employeeId, row);
      } else {
        employeeId = await WageSheetsRepository.createEmployee(row);
        byName.set(key, employeeId);
        if (row.uan) byUan.set(row.uan, employeeId);
      }
      matched.push({ ...row, employee_id: employeeId });
    }
    return matched;
  }

  static async requireSheet(id) {
    const sheet = await WageSheetsRepository.findSheetById(id);
    if (!sheet) throw ApiError.notFound('Wage sheet not found');
    return sheet;
  }

  static async deleteSheet(id) {
    const sheet = await this.requireSheet(id);
    if (sending.has(sheet.id)) throw ApiError.conflict('WhatsApp messages are still being sent for this sheet. Try again when they finish.');
    await WageSheetsRepository.deleteSheet(id);
    return sheet;
  }

  static async markPaid(id) {
    const sheet = await this.requireSheet(id);
    await WageSheetsRepository.markSheetPaid(id);
    return sheet;
  }

  static async setEmployeePhone(id, phone) {
    const changed = await WageSheetsRepository.updateEmployeePhone(id, phone);
    if (changed === 0) throw ApiError.notFound('Employee not found');
  }

  /**
   * Starts sending one template per employee and returns at once; progress shows on the sheet.
   * Already-sent rows are skipped, so pressing the button again only retries failures.
   */
  static async sendWhatsApp(id) {
    if (!whatsappConfigured()) {
      throw ApiError.badRequest('WhatsApp is not set up yet. Add the WhatsApp API details to the server settings.');
    }
    const sheet = await this.requireSheet(id);
    if (sending.has(sheet.id)) throw ApiError.conflict('WhatsApp messages are already being sent for this sheet.');

    sending.add(sheet.id);
    try {
      const rows = await WageSheetsRepository.findRows({ sheetId: sheet.id });
      const pending = rows.filter((row) => !row.whatsapp_sent_at);
      this.sendRows(pending)
        .catch((err) => console.error(`[WhatsApp] Sending stopped for wage sheet ${sheet.id}:`, err.message))
        .finally(() => sending.delete(sheet.id));
      return { queued: pending.length, alreadySent: rows.length - pending.length };
    } catch (err) {
      sending.delete(sheet.id);
      throw err;
    }
  }

  static async sendRows(rows) {
    for (const row of rows) {
      if (!(await WageSheetsRepository.claimWhatsApp(row.id))) continue;

      const phone = cleanPhoneNumber(row.phone);
      let messageId = null;
      let error = null;
      if (!phone || phone.length < 11) {
        error = 'No valid mobile number';
      } else {
        try {
          messageId = await sendWhatsAppTemplate(phone, templateValues(row));
        } catch (err) {
          error = err.name === 'TimeoutError' ? 'WhatsApp did not reply in time; the message may still have gone out' : err.message;
        }
      }
      await WageSheetsRepository.recordWhatsApp(row.id, { messageId, error });
    }
  }

  /** Delivery updates from Meta's webhook; anything that is not one of our wage messages matches no row. */
  static async applyWhatsAppStatuses(payload) {
    const statuses = (payload?.entry || [])
      .flatMap((entry) => entry.changes || [])
      .flatMap((change) => change.value?.statuses || []);
    for (const { id, status, errors } of statuses) {
      if (!id || !['delivered', 'read', 'failed'].includes(status)) continue;
      const reason = errors?.[0];
      await WageSheetsRepository.updateWhatsAppStatus(id, status, reason?.error_data?.details || reason?.title || 'WhatsApp could not deliver the message');
    }
  }
}
