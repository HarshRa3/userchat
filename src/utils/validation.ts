import { HttpError } from './error';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Validate that a value is a non-empty string and return its trimmed form.
 */
export const requireNonEmptyString = (value: unknown, fieldName: string): string => {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new HttpError(400, `${fieldName} is required and must be a non-empty string`);
  }
  return value.trim();
};

/**
 * Validate that a value is a valid UUID string.
 */
export const assertValidUuid = (value: unknown, fieldName: string): string => {
  const str = requireNonEmptyString(value, fieldName);
  if (!UUID_REGEX.test(str)) {
    throw new HttpError(400, `${fieldName} must be a valid UUID`);
  }
  return str;
};

/**
 * Parse a bounded positive integer query parameter.
 */
export const parseBoundedPositiveInt = (
  value: unknown,
  defaultValue: number,
  max: number,
  fieldName: string
): number => {
  if (value === undefined || value === null || value === '') {
    return defaultValue;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) {
    throw new HttpError(400, `${fieldName} must be an integer between 1 and ${max}`);
  }
  return parsed;
};
