import { Request, Response, Router } from 'express';
import { testConnection } from '../config/db';
import { testFirestoreConnection } from '../config/firebase';
import { getErrorMessage } from '../utils/error';

type ServiceHealth =
  | { status: 'connected'; timestamp?: Date }
  | { status: 'not_configured' }
  | { status: 'disconnected'; error: string }
  | { status: 'unknown' };

const router = Router();

router.get('/', async (_req: Request, res: Response): Promise<void> => {
  const services: {
    postgresql: ServiceHealth;
    firestore: ServiceHealth;
  } = {
    postgresql: { status: 'unknown' },
    firestore: { status: 'unknown' },
  };
  let healthy = true;

  try {
    const dbTime = await testConnection();
    services.postgresql = {
      status: 'connected',
      timestamp: dbTime.current_time,
    };
  } catch (err) {
    healthy = false;
    services.postgresql = {
      status: 'disconnected',
      error: getErrorMessage(err, 'Database connection failed'),
    };
  }

  try {
    const result = await testFirestoreConnection();
    services.firestore = result.configured
      ? { status: 'connected' }
      : { status: 'not_configured' };
  } catch (err) {
    healthy = false;
    services.firestore = {
      status: 'disconnected',
      error: getErrorMessage(err, 'Firestore connection failed'),
    };
  }

  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'degraded',
    services,
  });
});

export default router;
