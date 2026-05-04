import { Router } from 'express';
import { SyncSchedulerService } from '../services/jobs/sync-scheduler.service';
import prisma from '../lib/prisma';

const router = Router();

router.post('/:id/sync', async (req, res) => {
  try {
    const { id } = req.params;
    const device = await prisma.device.findUnique({ where: { id } });

    if (!device) {
      return res.status(404).json({ error: 'Device not found' });
    }

    // Run manual sync in background, return early
    SyncSchedulerService.syncDevice(device).catch(err => {
      console.error(`Manual sync failed for device ${id}:`, err);
    });

    res.json({ message: 'Sync queued successfully for device ' + device.name });
  } catch (error) {
    console.error('Error handling manual sync route:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Basic Device Fetching
router.get('/', async (req, res) => {
  try {
    const devices = await prisma.device.findMany();
    res.json(devices);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
