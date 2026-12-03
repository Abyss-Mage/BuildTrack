import { PurchaseRequisitionsRepository } from './purchaseRequisitions.repository.js';
import { ApiError } from '../../utils/ApiError.js';
import { assertOwnRecord } from '../../utils/siteScope.js';
import { UsersRepository } from '../users/users.repository.js';

// Amount is always worked out here so a tampered form cannot change the total
const withAmounts = (items) =>
  items.map((item, index) => ({
    ...item,
    sr_no: index + 1,
    amount: item.rate === null ? 0 : Number((item.quantity * item.rate).toFixed(2)),
  }));

export class PurchaseRequisitionsService {
  static getAll(filters, user) {
    return PurchaseRequisitionsRepository.findAll(filters, user);
  }

  static async getById(id, user) {
    const requisition = await PurchaseRequisitionsRepository.findById(id);
    if (!requisition) throw ApiError.notFound('Purchase requisition not found');
    assertOwnRecord(user, requisition.created_by);
    return requisition;
  }

  static async create(data, user) {
    return PurchaseRequisitionsRepository.create(data, withAmounts(data.items), user.id);
  }

  static async getEditable(id, user) {
    const requisition = await this.getById(id, user);
    if (user.role === 'site_in_charge' && requisition.created_by !== user.id) {
      throw ApiError.forbidden('You can only change requisitions you created.');
    }
    return requisition;
  }

  static async update(id, data, user) {
    await this.getEditable(id, user);
    return PurchaseRequisitionsRepository.update(id, data, withAmounts(data.items));
  }

  // Anyone who can open the requisition signs an empty box with their own name; it then stays locked
  static async sign(id, field, user) {
    const requisition = await this.getById(id, user);
    if (requisition[field] || !(await PurchaseRequisitionsRepository.sign(id, field, user.id))) {
      throw ApiError.conflict('This box is already signed and cannot be changed.');
    }
    return PurchaseRequisitionsRepository.findById(id);
  }

  // Admin only (enforced on the route): put another person in a box, or clear it
  static async correctSignOff(id, field, userId, user) {
    const before = await this.getById(id, user);
    if (userId) {
      const signer = await UsersRepository.findById(userId);
      if (!signer || !signer.is_active) throw ApiError.badRequest('Select an active user');
    }
    await PurchaseRequisitionsRepository.setSignOff(id, field, userId);
    return { before, after: await PurchaseRequisitionsRepository.findById(id) };
  }

  static async delete(id, user) {
    const requisition = await this.getEditable(id, user);
    await PurchaseRequisitionsRepository.delete(id);
    return requisition;
  }
}
