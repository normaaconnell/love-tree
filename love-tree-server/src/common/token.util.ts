import { createHmac } from 'crypto';
import { CONFIG } from '../config';

export interface TokenPayload {
  sub: string;
  role: 'user' | 'admin';
  exp: number;
}

function b64url(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

export function signToken(sub: string, role: 'user' | 'admin' = 'user', ttlHours: number = CONFIG.tokenTtlHours): string {
  const payload: TokenPayload = {
    sub,
    role,
    exp: Date.now() + ttlHours * 60 * 60 * 1000
  };
  const body = b64url(JSON.stringify(payload));
  const sig = createHmac('sha256', CONFIG.jwtSecret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyToken(token: string | undefined | null): TokenPayload | null {
  if (!token || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = createHmac('sha256', CONFIG.jwtSecret).update(body).digest('base64url');
  if (expected !== sig) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenPayload;
    if (!payload.sub || !payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}
