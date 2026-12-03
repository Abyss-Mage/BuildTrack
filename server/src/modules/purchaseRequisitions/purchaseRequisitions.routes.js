import { Router } from 'express';
import {
  getRequisitions,
  getRequisition,
  createRequisition,
  updateRequisition,
  deleteRequisition,
  exportRequisitions,
  signRequisition,
  correctSignOff,
  exportRequisition,
} from './purchaseRequisitions.controller.js';
import { requisitionSchema, signSchema, correctSignSchema } from './purchaseRequisitions.validation.js';
import { auth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { authorize } from '../../middleware/authorize.js';

const router = Router();

router.use(auth);

router.get('/', getRequisitions);
router.get('/export/:format', exportRequisitions);
router.get('/:id', getRequisition);
router.get('/:id/export/:format', exportRequisition);
router.post('/', validate(requisitionSchema), createRequisition);
router.put('/:id', validate(requisitionSchema), updateRequisition);
router.delete('/:id', deleteRequisition);
router.post('/:id/sign/:field', validate(signSchema), signRequisition);
router.put('/:id/sign/:field', authorize('admin'), validate(correctSignSchema), correctSignOff);

export default router;
