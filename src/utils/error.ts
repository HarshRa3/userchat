interface ErrorWithDetails {
  message?: string;
  code?: string;
  errors?: Array<{ message?: string }>;
}

export const getErrorMessage = (err: unknown, fallback = 'Unknown error'): string => {
  if (!err || typeof err !== 'object') {
    return fallback;
  }
  const details = err as ErrorWithDetails;
  return details.message || details.errors?.[0]?.message || details.code || fallback;
};
