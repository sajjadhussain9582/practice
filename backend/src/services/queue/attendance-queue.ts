import { Queue } from 'bullmq';
import IORedis from 'ioredis';

// Basic Redis connection
const connection = new IORedis(process.env.REDIS_URL || 'redis://127.0.0.1:6379');

export const attendanceQueue = new Queue('AttendanceSync', {
  connection
});
