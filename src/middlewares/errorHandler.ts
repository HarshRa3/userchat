import { NextFunction, Request, Response } from 'express';
import env from '../config/env';

export interface AppError extends Error {
  statusCode?: number;
  status?: number;
}

export const notFound = (req: Request, _res: Response, next: NextFunction): void => {
  const error: AppError = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  error.statusCode = 404;
  next(error);
};

export const errorHandler = (
  err: AppError,
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  const statusCode = err.statusCode || err.status || 500;
  const response: { status: 'error'; message: string; stack?: string } = {
    status: 'error',
    message: err.message || 'Internal Server Error',
  };

  if (env.nodeEnv === 'development' && err.stack) {
    response.stack = err.stack;
  }

  res.status(statusCode).json(response);
};
