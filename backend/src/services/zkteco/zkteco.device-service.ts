import ZKLib from 'zkteco-js';
import { subHours } from 'date-fns';

export interface ZKTecoAttendance {
  uid: string;
  id: string;
  state: number;
  timestamp: Date;
  type: number;
}

export class ZKTecoDeviceService {
  private device: any;
  private ip: string;
  private port: number;

  constructor(ip: string, port: number = 4370) {
    this.ip = ip;
    this.port = port;
    this.device = new ZKLib(ip, port, 5200, 5000); // ip, port, inport, timeout
  }

  public async connect(): Promise<boolean> {
    try {
      console.log(`Connecting to ZKTeco device at ${this.ip}:${this.port}...`);
      await this.device.createSocket();
      return true;
    } catch (error) {
      console.error(`Failed to connect to ZKTeco device at ${this.ip}:${this.port}:`, error);
      throw new Error(`Device Connection Failed: ${this.ip}:${this.port}`);
    }
  }

  public async disconnect(): Promise<void> {
    try {
      await this.device.disconnect();
      console.log(`Disconnected from ZKTeco device at ${this.ip}:${this.port}`);
    } catch (error) {
      console.error(`Error disconnecting from ZKTeco device at ${this.ip}:${this.port}:`, error);
    }
  }

  public async getUsers(): Promise<Array<{ uid: string; name: string }>> {
    try {
      const result = await this.device.getUsers();
      let users: any[] = [];

      if (Array.isArray(result)) {
        users = result;
      } else if (result && typeof result === 'object' && Array.isArray(result.data)) {
        users = result.data;
      }

      // Debug shape — useful when pairing UI shows IDs that don't match attendance logs.
      console.log('[DEBUG getUsers] sample raw entry:', JSON.stringify(users[0] ?? null));

      return users
        .map((u: any) => ({
          uid: String(u.user_id ?? u.userId ?? u.uid ?? u.id ?? ''),
          name: String(u.name ?? u.userName ?? '').trim(),
        }))
        .filter((u) => u.uid.length > 0);
    } catch (error) {
      console.error(`Failed to fetch users from device ${this.ip}:${this.port}:`, error);
      throw error;
    }
  }

  public async getRecentAttendanceLogs(): Promise<ZKTecoAttendance[]> {
    try {
      const result = await this.device.getAttendances();
      let logs: any[] = [];

      // Handle the different possible shapes of the zkteco-js response
      if (Array.isArray(result)) {
        logs = result;
      } else if (result && typeof result === 'object' && result.data && Array.isArray(result.data)) {
        logs = result.data;
      }

      if (logs.length === 0) {
        return [];
      }

      // V1 MVP Safeguard: Fixed timeframe (last 48 hours only)
      const cutoffDate = subHours(new Date(), 48);

      const recentLogs: ZKTecoAttendance[] = logs
        .map((log: any) => {
          const dateVal = log.record_time ?? log.recordTime ?? log.timestamp;
          const timestamp = dateVal ? new Date(dateVal) : new Date(NaN);

          return {
            uid: String(log.user_id ?? log.uid ?? log.userId ?? log.id ?? ''),
            id: String(log.sn ?? log.id ?? ''),
            state: log.state ?? 0,
            timestamp,
            type: log.type ?? 0,
          };
        })
        .filter((log: ZKTecoAttendance) => {
          if (log.uid.length === 0) return false;
          if (isNaN(log.timestamp.getTime())) return false;
          const year = log.timestamp.getUTCFullYear();
          if (year < 2020 || year > 2030) return false;
          return log.timestamp >= cutoffDate;
        });

      return recentLogs;
    } catch (error) {
      console.error(`Failed to fetch attendance from device ${this.ip}:${this.port}:`, error);
      throw error;
    }
  }
}
