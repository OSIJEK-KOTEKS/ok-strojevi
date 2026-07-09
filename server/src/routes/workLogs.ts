import { Router } from 'express';
import {
  createWorkLog,
  listWorkLogs,
  deleteWorkLog,
} from '../controllers/workLogController';
import { requireAuth, adminOnly, superadminOnly } from '../middleware/auth';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

// Any authenticated user can submit a daily machine log…
router.post('/', requireAuth, asyncHandler(createWorkLog));
// …only admins can review all submissions…
router.get('/', ...adminOnly, asyncHandler(listWorkLogs));
// …and only a superadmin can delete them.
router.delete('/:id', ...superadminOnly, asyncHandler(deleteWorkLog));

export default router;
