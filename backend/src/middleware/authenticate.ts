import type { Request, Response, NextFunction } from 'express';
import { resolveAccessToken } from '../lib/resolveAccessToken';

export function authenticate(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing or invalid authorization header' });
    return;
  }

  const token = authHeader.slice(7);
  void (async () => {
    try {
      const payload = await resolveAccessToken(token);
      if (!payload) {
        res.status(401).json({ error: 'Invalid or expired token' });
        return;
      }
      req.user = payload;
      next();
    } catch (err) {
      next(err);
    }
  })();
}
