import { Router } from 'express';
import {
  createWorkLog,
  listWorkLogs,
  deleteWorkLog,
  listPendingOvjere,
  resolveOvjera,
} from '../controllers/workLogController';
import { requireAuth, adminOnly, superadminOnly } from '../middleware/auth';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

// Any authenticated user can submit a daily machine log…
router.post('/', requireAuth, asyncHandler(createWorkLog));
// …a chosen verifier can list and resolve fueling approvals assigned to them…
router.get('/ovjere/pending', requireAuth, asyncHandler(listPendingOvjere));
router.patch('/:id/ovjera', requireAuth, asyncHandler(resolveOvjera));
// …only admins can review all submissions…
router.get('/', ...adminOnly, asyncHandler(listWorkLogs));
// …and only a superadmin can delete them.
router.delete('/:id', ...superadminOnly, asyncHandler(deleteWorkLog));

export default router;
