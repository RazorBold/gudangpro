import { scrypt, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
const derive = promisify(scrypt);

export async function hashPassword(pw) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${(await derive(pw, salt, 32)).toString('hex')}`;
}
export async function checkPassword(pw, stored) {
  const [salt, hash] = stored.split(':');
  return timingSafeEqual(Buffer.from(hash, 'hex'), await derive(pw, salt, 32));
}
export const newToken = () => randomBytes(32).toString('hex');
export const hashToken = (t) => createHash('sha256').update(t).digest('hex');
