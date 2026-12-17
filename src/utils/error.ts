interface ErrorWithDetails {
  message?: string;
  code?: string;
  errors?: Array<{ message?: string }>;
}

/**
 * HTTP error carrying a status code for the Express error handler.
 */
export class HttpError extends Error {
  public readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
  }
}

/**
 * Extract a readable message from standard Errors and AggregateErrors.
 */
export const getErrorMessage = (err: unknown, fallback = 'Unknown error'): string => {
  if (!err || typeof err !== 'object') {
    return fallback;
  }
  const details = err as ErrorWithDetails;
  return details.message || details.errors?.[0]?.message || details.code || fallback;
};
