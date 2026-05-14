import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import prisma from './lib/prisma';

import authRoutes from './routes/auth';
import orgRoutes from './routes/organizations';
import employeeRoutes from './routes/employees';
import attendanceRoutes from './routes/attendance';
import payrollRoutes from './routes/payroll';
import leaveRoutes from './routes/leave';
import documentRoutes from './routes/documents';
import dashboardRoutes from './routes/dashboard';
import deviceRoutes from './routes/device.routes';
import shiftRoutes from './routes/shifts';
import departmentRoutes from './routes/departments';
import jobRoleRoutes from './routes/job-roles';
import leavePolicyRoutes from './routes/leave-policies';
import onboardingRoutes from './routes/onboarding.routes';
import { cleanupDocsQueue } from './queues/cleanupDocs.queue';
import { SyncSchedulerService } from './services/jobs/sync-scheduler.service';
import './services/queue/attendance-worker';
import './queues/cleanupDocs.worker';

const app = express();
const preferredPort = Number(process.env.PORT ?? 4000);
const PORT_TRIES = 30;

function listenOnAvailablePort(server: http.Server, fromPort: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const attempt = (port: number) => {
      if (port > fromPort + PORT_TRIES) {
        reject(new Error(`No free TCP port between ${fromPort} and ${port - 1}`));
        return;
      }

      const onError = (err: NodeJS.ErrnoException) => {
        server.off('error', onError);
        if (err.code === 'EADDRINUSE') {
          server.close(() => attempt(port + 1));
        } else {
          reject(err);
        }
      };

      server.once('error', onError);
      server.listen(port, () => {
        server.off('error', onError);
        resolve(port);
      });
    };
    attempt(fromPort);
  });
}

// ─── Global Middleware ────────────────────────────────────────────────────────
app.use(cors({
  origin: process.env.FRONTEND_URL ?? 'http://localhost:5173',
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ─── API Routes ───────────────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/super/organizations', orgRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/payroll', payrollRoutes);
app.use('/api/leave', leaveRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/devices', deviceRoutes);
app.use('/api/shifts', shiftRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/job-roles', jobRoleRoutes);
app.use('/api/leave-policies', leavePolicyRoutes);
app.use('/api/onboarding', onboardingRoutes);

// ─── 404 Handler ─────────────────────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// ─── Global Error Handler ─────────────────────────────────────────────────────
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[Error]', err.message);
  res.status(500).json({ error: 'Internal server error' });
});

// ─── Start Server ─────────────────────────────────────────────────────────────
async function start() {
  try {
    await prisma.$connect();
    console.log('✅ Database connected');

    await cleanupDocsQueue.add('cleanup', {}, {
      repeat: { every: 6 * 60 * 60 * 1000 },
      jobId: 'onboarding-doc-cleanup-repeatable',
    });

    if (process.env.AUTO_START_SCHEDULER === 'true') {
      SyncSchedulerService.start();
    }

    const server = http.createServer(app);
    const boundPort = await listenOnAvailablePort(server, preferredPort);
    if (boundPort !== preferredPort) {
      console.warn(
        `⚠️ Port ${preferredPort} was in use; using ${boundPort}. ` +
          `Stop the other process or set PORT=${boundPort} in .env (and VITE_API_URL when using the frontend).`
      );
    }
    console.log(`🚀 TeamOps API running on http://localhost:${boundPort}`);
    console.log(`📋 Health check: http://localhost:${boundPort}/health`);
  } catch (err) {
    console.error('❌ Failed to start server:', err);
    process.exit(1);
  }
}

start();
