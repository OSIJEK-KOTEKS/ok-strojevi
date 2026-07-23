import { Router } from 'express';
import {
  listUsers,
  listUserOptions,
  listControlUserOptions,
  getUserLoginHistory,
  createUser,
  updateUser,
  updateUserFlags,
  deleteUser,
} from '../controllers/userController';
import { requireAuth, adminOnly, superadminOnly } from '../middleware/auth';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

// Auth-only selection lists; must be declared before the superadmin routes.
router.get('/options', requireAuth, asyncHandler(listUserOptions));
router.get('/options/control', requireAuth, asyncHandler(listControlUserOptions));

// Admins may view the list and toggle the gorivo/kontrola flags…
router.get('/', ...adminOnly, asyncHandler(listUsers));
router.patch('/:id/flags', ...adminOnly, asyncHandler(updateUserFlags));
// …and inspect anyone's sign-in history.
router.get('/:id/logins', ...adminOnly, asyncHandler(getUserLoginHistory));
// …but only superadmins may create, fully edit, or delete users.
router.post('/', ...superadminOnly, asyncHandler(createUser));
router.put('/:id', ...superadminOnly, asyncHandler(updateUser));
router.delete('/:id', ...superadminOnly, asyncHandler(deleteUser));

export default router;
