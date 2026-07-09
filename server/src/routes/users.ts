import { Router } from 'express';
import {
  listUsers,
  listUserOptions,
  createUser,
  updateUser,
  deleteUser,
} from '../controllers/userController';
import { requireAuth, superadminOnly } from '../middleware/auth';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

// Auth-only selection list; must be declared before the superadmin routes.
router.get('/options', requireAuth, asyncHandler(listUserOptions));

router.get('/', ...superadminOnly, asyncHandler(listUsers));
router.post('/', ...superadminOnly, asyncHandler(createUser));
router.put('/:id', ...superadminOnly, asyncHandler(updateUser));
router.delete('/:id', ...superadminOnly, asyncHandler(deleteUser));

export default router;
