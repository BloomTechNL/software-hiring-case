import { Err, Ok, Result } from '@technical/result-monad';
import zlib from 'zlib';

type Errors = 'InvalidBase64';

export class Base64Data {
  private constructor(private readonly value: string) {}

  static encode(value: string): Base64Data {
    const deflated = zlib.deflateRawSync(Buffer.from(value, 'utf-8'), {
      level: 9,
    });
    return new Base64Data(deflated.toString('base64'));
  }

  static parse(value: string): Result<Base64Data, Errors> {
    try {
      return new Ok(new Base64Data(Buffer.from(value, 'base64').toString('base64')));
    } catch {
      return new Err('InvalidBase64');
    }
  }

  byteSize(): number {
    return Math.ceil((this.value.length * 3) / 4);
  }

  toString(): string {
    return this.value;
  }

  toUint8Array(): Uint8Array {
    return new Uint8Array(Buffer.from(this.value, 'base64'));
  }
}
