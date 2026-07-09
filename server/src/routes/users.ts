import { Router } from 'express';
import {
  listUsers,
  createUser,
  updateUser,
  deleteUser,
} from '../controllers/userController';
import { superadminOnly } from '../middleware/auth';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

router.get('/', ...superadminOnly, asyncHandler(listUsers));
router.post('/', ...superadminOnly, asyncHandler(createUser));
router.put('/:id', ...superadminOnly, asyncHandler(updateUser));
router.delete('/:id', ...superadminOnly, asyncHandler(deleteUser));

export default router;
