import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';

const SCRYPT_N = 16_384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const SALT_BYTES = 16;
const SECRET_BYTES = 24;
const HASH_PREFIX = 'scrypt';

function deriveScryptKey(
  secret: string,
  saltHex: string,
  n: number,
  r: number,
  p: number,
  keylen: number,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(
      secret,
      Buffer.from(saltHex, 'hex'),
      keylen,
      { N: n, r, p, maxmem: 64 * 1024 * 1024 },
      (err, derivedKey) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(derivedKey);
      },
    );
  });
}

export function generateGmSecret(): string {
  return randomBytes(SECRET_BYTES).toString('base64url');
}

export async function hashGmSecret(secret: string): Promise<string> {
  const saltHex = randomBytes(SALT_BYTES).toString('hex');
  const derived = await deriveScryptKey(
    secret,
    saltHex,
    SCRYPT_N,
    SCRYPT_R,
    SCRYPT_P,
    SCRYPT_KEYLEN,
  );
  return `${HASH_PREFIX}$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${saltHex}$${derived.toString('hex')}`;
}

export async function verifyGmSecret(
  secret: string,
  storedHash: string,
): Promise<boolean> {
  if (typeof secret !== 'string' || secret.length === 0 || typeof storedHash !== 'string') {
    return false;
  }

  const parts = storedHash.split('$');
  if (parts.length !== 6) {
    return false;
  }

  const [prefix, rawN, rawR, rawP, saltHex, expectedHex] = parts;
  if (
    prefix !== HASH_PREFIX ||
    !rawN ||
    !rawR ||
    !rawP ||
    !saltHex ||
    !expectedHex
  ) {
    return false;
  }

  const n = Number(rawN);
  const r = Number(rawR);
  const p = Number(rawP);
  if (
    !Number.isInteger(n) ||
    !Number.isInteger(r) ||
    !Number.isInteger(p) ||
    n <= 0 ||
    r <= 0 ||
    p <= 0
  ) {
    return false;
  }

  let expectedBuf: Buffer;
  try {
    expectedBuf = Buffer.from(expectedHex, 'hex');
    if (expectedBuf.length === 0 || expectedBuf.length * 2 !== expectedHex.length) {
      return false;
    }
  } catch {
    return false;
  }

  try {
    const derived = await deriveScryptKey(
      secret,
      saltHex,
      n,
      r,
      p,
      expectedBuf.length,
    );
    if (derived.length !== expectedBuf.length) {
      return false;
    }
    return timingSafeEqual(derived, expectedBuf);
  } catch {
    return false;
  }
}
