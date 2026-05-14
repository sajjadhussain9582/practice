import { Worker } from 'bullmq';
import IORedis from 'ioredis';
import { cleanupOrphanDocs } from '../services/onboarding.service';

const connection = new IORedis(process.env.REDIS_URL || 'redis://127.0.0.1:6379', {
  maxRetriesPerRequest: null,
});

const cleanupDocsWorker = new Worker(
  'OnboardingDocCleanup',
  async () => {
    const deleted = await cleanupOrphanDocs();
    console.log(`[OnboardingDocCleanup] Removed ${deleted} orphan document(s)`);
  },
  { connection },
);

cleanupDocsWorker.on('failed', (_job, err) => {
  console.error('[OnboardingDocCleanup] Job failed:', err);
});
