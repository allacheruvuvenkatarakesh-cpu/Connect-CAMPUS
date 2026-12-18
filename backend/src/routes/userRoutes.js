import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  createUser,
  deleteUser,
  getUser,
  listUsers,
  resetUserPassword,
  updateUser,
} from '../controllers/userController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { requireDb } from '../middleware/requireDb.js';
import { requirePermission } from '../middleware/roleMiddleware.js';
import { validateBody } from '../middleware/validate.js';
import { createUserSchema, resetPasswordSchema, updateUserSchema } from '../validation/authSchemas.js';

const router = Router();
router.use(requireDb, authenticate);

const canRead = requirePermission(PERMISSIONS.USERS_READ);
const canManage = requirePermission(PERMISSIONS.USERS_MANAGE);

router.get('/', canRead, listUsers);
router.get('/:id', canRead, getUser);
router.post('/', canManage, validateBody(createUserSchema), createUser);
router.put('/:id', canManage, validateBody(updateUserSchema), updateUser);
router.post('/:id/reset-password', canManage, validateBody(resetPasswordSchema), resetUserPassword);
router.delete('/:id', canManage, deleteUser);

export default router;
