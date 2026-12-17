import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';

import env from './config/env';
import apiRoutes from './routes';
import { createChatRouter } from './routes/chat.routes';
import { createUserRouter } from './routes/user.routes';
import { errorHandler, notFound } from './middlewares/errorHandler';
import { ChatService, chatService } from './services/chat.service';

export const createApp = (service: ChatService = chatService): Express => {
  const app = express();

  app.use(helmet());
  app.use(cors());
  if (env.nodeEnv !== 'test') {
    app.use(morgan(env.nodeEnv === 'development' ? 'dev' : 'combined'));
  }
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  app.get('/', (_req: Request, res: Response) => {
    res.json({
      message: 'Express + PostgreSQL + Firebase Firestore API is running',
      health: '/api/health',
    });
  });

  app.use('/api', apiRoutes);
  app.use('/chat', createChatRouter(service));
  app.use('/user', createUserRouter(service));

  app.use(notFound);
  app.use(errorHandler);

  return app;
};

const app = createApp();

export default app;
