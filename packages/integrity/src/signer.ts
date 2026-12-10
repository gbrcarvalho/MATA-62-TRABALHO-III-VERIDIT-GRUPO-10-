import { createHmac, timingSafeEqual } from 'node:crypto';

export abstract class ManifestSigner {
  abstract sign(payload: string): string;
  abstract verify(payload: string, signature: string): boolean;
}

const MIN_SECRET_LENGTH = 32;
const HMAC_SHA256_BYTES = 32;

export class HmacManifestSigner extends ManifestSigner {
  private readonly secret: string;

  constructor(secret: string) {
    super();

    if (!secret || secret.length < MIN_SECRET_LENGTH) {
      throw new Error(
        `INTEGRITY_SIGNING_SECRET ausente ou fraco (mín. ${MIN_SECRET_LENGTH} caracteres)`,
      );
    }

    this.secret = secret;
  }

  sign(payload: string): string {
    return createHmac('sha256', this.secret).update(payload).digest('hex');
  }

  verify(payload: string, signature: string): boolean {
    if (!signature) return false;

    const expected = Buffer.from(this.sign(payload), 'hex');
    const provided = Buffer.from(signature, 'hex');

    if (provided.length !== HMAC_SHA256_BYTES) return false;

    return timingSafeEqual(expected, provided);
  }
}
