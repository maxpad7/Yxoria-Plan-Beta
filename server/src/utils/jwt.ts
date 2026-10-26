import '../lib/env.js';
import jwt, { SignOptions } from 'jsonwebtoken';

const isProduction = process.env.NODE_ENV === 'production';
const JWT_SECRET_RAW = process.env.JWT_SECRET;
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';
const JWT_RESET_EXPIRES_IN = process.env.JWT_RESET_EXPIRES_IN || '1h';

if (!JWT_SECRET_RAW || JWT_SECRET_RAW.trim() === '') {
  if (isProduction) {
    console.error('[JWT] ERREUR FATALE — JWT_SECRET non défini en production.');
    console.error("[JWT] Générez une clé aléatoire longue (ex: `node -e \"console.log(require('crypto').randomBytes(48).toString('hex'))\"`) et définissez-la dans le panel Infomaniak.");
    process.exit(1);
  } else {
    console.warn('[JWT] ⚠️  JWT_SECRET non défini — utilisation de dev-secret (DÉVELOPPEMENT UNIQUEMENT).');
  }
}
const JWT_SECRET = JWT_SECRET_RAW || 'dev-secret';

export interface JwtPayload {
  userId: number;
  email: string;
  role: string;
}

export function signToken(payload: JwtPayload): string {
  const options: SignOptions = { expiresIn: JWT_EXPIRES_IN as unknown as SignOptions['expiresIn'] };
  return jwt.sign(payload, JWT_SECRET, options);
}

export function signResetToken(payload: JwtPayload): string {
  const options: SignOptions = { expiresIn: JWT_RESET_EXPIRES_IN as unknown as SignOptions['expiresIn'] };
  return jwt.sign(payload, JWT_SECRET, options);
}

export function verifyToken(token: string): JwtPayload {
  return jwt.verify(token, JWT_SECRET) as JwtPayload;
}
