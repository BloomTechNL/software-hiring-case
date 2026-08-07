import { Result, assertOk } from '@technical/result-monad';
import { z } from 'zod';

export function stringParse<T, E extends string>(
  fn: (val: string) => Result<T, E>,
  errorMessages?: Record<E, string>
) {
  return z.string().transform((val, ctx): T => {
    const result = fn(val);

    if (result.isErr()) {
      ctx.addIssue({
        code: 'custom',
        message: errorMessages?.[result.value] ?? result.value,
      });

      return z.NEVER;
    }
    assertOk(result);

    return result.value;
  });
}
