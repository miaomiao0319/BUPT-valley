import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';

const parameters = { parallelism: 1, passes: 2, memory: 19 * 1024, tagLength: 32 };
const prefix = '$argon2id$v=19$m=19456,t=2,p=1$';

function derive(password: string, nonce: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    argon2('argon2id', { ...parameters, message: password, nonce }, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

const encode = (value: Buffer) => value.toString('base64').replace(/=+$/, '');

export async function hashPassword(password: string): Promise<string> {
  const nonce = randomBytes(16);
  return prefix + encode(nonce) + '$' + encode(await derive(password, nonce));
}

export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  if (!encoded.startsWith(prefix)) return false;
  const match = /^([A-Za-z0-9+/]{22})\$([A-Za-z0-9+/]{43})$/.exec(encoded.slice(prefix.length));
  if (!match) return false;
  const nonce = Buffer.from(match[1]!, 'base64');
  const expected = Buffer.from(match[2]!, 'base64');
  if (encode(nonce) !== match[1] || encode(expected) !== match[2]) return false;
  return timingSafeEqual(await derive(password, nonce), expected);
}
