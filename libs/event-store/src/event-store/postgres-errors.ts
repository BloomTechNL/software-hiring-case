// https://www.postgresql.org/docs/current/errcodes-appendix.html
const UNIQUE_VIOLATION = '23505';
const DUPLICATE_OBJECT = '42710';
const DUPLICATE_TABLE = '42P07';

export function isDuplicateError(error: unknown): boolean {
  const pgError = error as { code?: string; message: string };
  return (
    pgError.code === UNIQUE_VIOLATION ||
    pgError.code === DUPLICATE_OBJECT ||
    pgError.code === DUPLICATE_TABLE
  );
}
