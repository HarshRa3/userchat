import { Server } from 'http';
import env from './config/env';
import { pool, testConnection } from './config/db';
import { initDatabaseSchema } from './config/schema';
import { testFirestoreConnection } from './config/firebase';
import { getErrorMessage } from './utils/error';
import app from './app';

let server: Server | undefined;

const startServer = async (): Promise<void> => {
  try {
    await testConnection();
    await initDatabaseSchema();
    console.log('Connected to PostgreSQL and verified schema');
  } catch (err) {
    console.warn(
      'PostgreSQL connection/schema check failed on startup:',
      getErrorMessage(err, 'Unable to connect to PostgreSQL')
    );
  }

  try {
    const firestoreStatus = await testFirestoreConnection();
    if (firestoreStatus.configured) {
      console.log('Connected to Firebase Firestore');
    } else {
      console.warn('Firebase Firestore is not configured yet (set credentials in .env)');
    }
  } catch (err) {
    console.warn(
      'Firebase Firestore connection check failed on startup:',
      getErrorMessage(err, 'Unable to connect to Firebase Firestore')
    );
  }

  server = app.listen(env.port, () => {
    console.log(`Server running in ${env.nodeEnv} mode on http://localhost:${env.port}`);
  });
};

const shutdown = async (signal: string): Promise<void> => {
  console.log(`\nReceived ${signal}. Shutting down gracefully...`);
  if (server) {
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  } else {
    await pool.end();
    process.exit(0);
  }
};

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});
process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});

void startServer();
