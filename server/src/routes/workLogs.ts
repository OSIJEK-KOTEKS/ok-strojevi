import { Router } from 'express';
import {
  createWorkLog,
  listWorkLogs,
  listMyWorkLogs,
  getWorkLog,
  updateWorkLog,
  deleteWorkLog,
  getLastReading,
  listPendingOvjere,
  listOvjere,
  resolveOvjera,
  listPendingPotvrde,
  listPotvrde,
  resolvePotvrda,
} from '../controllers/workLogController';
import { requireAuth, adminOnly, superadminOnly } from '../middleware/auth';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

// Any authenticated user can submit a daily machine log…
router.post('/', requireAuth, asyncHandler(createWorkLog));
// …and review their own submissions (server-scoped to createdBy)…
router.get('/mine', requireAuth, asyncHandler(listMyWorkLogs));
// …and check a machine's last counter reading while filling the form…
router.get('/last-reading', requireAuth, asyncHandler(getLastReading));
// …a chosen verifier can list and resolve fueling approvals assigned to them…
router.get('/ovjere/pending', requireAuth, asyncHandler(listPendingOvjere));
router.get('/ovjere', requireAuth, asyncHandler(listOvjere));
router.patch('/:id/ovjera', requireAuth, asyncHandler(resolveOvjera));
// …a chosen confirmer (kontrola flag) can list and resolve work-log confirmations…
router.get('/potvrde/pending', requireAuth, asyncHandler(listPendingPotvrde));
// …and see every log ever assigned to them, resolved ones included…
router.get('/potvrde', requireAuth, asyncHandler(listPotvrde));
router.patch('/:id/potvrda', requireAuth, asyncHandler(resolvePotvrda));
// …only admins can review all submissions…
router.get('/', ...adminOnly, asyncHandler(listWorkLogs));
// …an author can fetch and edit their own log (every edit is recorded in its
// history). Declared after the literal paths above so `/mine` still wins.
router.get('/:id', requireAuth, asyncHandler(getWorkLog));
router.put('/:id', requireAuth, asyncHandler(updateWorkLog));
// …and only a superadmin can delete them.
router.delete('/:id', ...superadminOnly, asyncHandler(deleteWorkLog));

export default router;
