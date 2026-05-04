import { Router } from 'express';
import { SyncSchedulerService } from '../services/jobs/sync-scheduler.service';
import { ZKTecoDeviceService } from '../services/zkteco/zkteco.device-service';
import prisma from '../lib/prisma';
import { authenticate } from '../middleware/authenticate';
import { requireRole, requireOrgAccess } from '../middleware/roleGuard';

const router = Router();
router.use(authenticate, requireOrgAccess);

// ─── List devices in current org ──────────────────────────────────────────────
router.get('/', requireRole('HR_ADMIN', 'SUPER_ADMIN'), async (req, res) => {
  try {
    const devices = await prisma.device.findMany({
      where: { orgId: req.user.orgId! },
      orderBy: { createdAt: 'desc' },
    });
    res.json(devices);
  } catch (error) {
    console.error('Error listing devices:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── List enrolled users on a device (for pairing dropdown) ───────────────────
router.get('/:id/users', requireRole('HR_ADMIN'), async (req, res) => {
  try {
    const device = await prisma.device.findFirst({
      where: { id: req.params.id, orgId: req.user.orgId! },
    });
    if (!device) {
      res.status(404).json({ error: 'Device not found' });
      return;
    }

    const service = new ZKTecoDeviceService(device.ipAddress, device.port);
    try {
      await service.connect();
      const users = await service.getUsers();
      res.json({ users });
    } finally {
      await service.disconnect().catch(() => {});
    }
  } catch (error) {
    console.error('Error fetching device users:', error);
    res.status(502).json({ error: 'Could not reach device' });
  }
});

// ─── Manual sync ──────────────────────────────────────────────────────────────
router.post('/:id/sync', requireRole('HR_ADMIN'), async (req, res) => {
  try {
    const device = await prisma.device.findFirst({
      where: { id: req.params.id, orgId: req.user.orgId! },
    });

    if (!device) {
      res.status(404).json({ error: 'Device not found' });
      return;
    }

    SyncSchedulerService.syncDevice(device).catch((err) => {
      console.error(`Manual sync failed for device ${device.id}:`, err);
    });

    res.json({ message: `Sync queued successfully for device ${device.name}` });
  } catch (error) {
    console.error('Error handling manual sync route:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
