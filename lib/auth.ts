import 'server-only';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { SignJWT, jwtVerify, type JWTPayload } from 'jose';
import { getDb } from './db';
import type { UserDoc } from './types';

const SESSION_COOKIE = 'ph_session';
const CHALLENGE_COOKIE = 'ph_webauthn';
const SESSION_DAYS = 60;

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error('AUTH_SECRET must be set to a random string of at least 32 characters.');
  return new TextEncoder().encode(s);
}

async function sign(payload: JWTPayload, expiresIn: string) {
  return new SignJWT(payload).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime(expiresIn).sign(secret());
}

async function verify<T extends JWTPayload>(token: string | undefined): Promise<T | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ['HS256'] });
    return payload as T;
  } catch {
    return null;
  }
}

async function cookieOptions(maxAge: number) {
  const secure = (await getOrigin()).startsWith('https://');
  return { httpOnly: true, sameSite: 'lax' as const, secure, path: '/', maxAge };
}

// ---------- sessions ----------

export async function setSession(userId: string) {
  const token = await sign({ sub: userId }, `${SESSION_DAYS}d`);
  (await cookies()).set(SESSION_COOKIE, token, await cookieOptions(SESSION_DAYS * 24 * 3600));
}

export async function clearSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** The signed-in user, including one who hasn't finished sign-up (name + terms) yet. */
export const getSessionUser = cache(async () => {
  const payload = await verify((await cookies()).get(SESSION_COOKIE)?.value);
  if (!payload?.sub) return null;
  const { users } = await getDb();
  return users.findOne({ _id: payload.sub });
});

export function isOnboarded(user: UserDoc) {
  return !!user.name && !!user.termsAcceptedAt;
}

/** The signed-in user, only once they have a name and accepted the terms. Everything except finishing sign-up uses this. */
export const getCurrentUser = cache(async () => {
  const user = await getSessionUser();
  return user && isOnboarded(user) ? user : null;
});

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect('/');
  return user;
}

// ---------- WebAuthn ceremony state (short-lived signed cookie) ----------

export interface ChallengeState extends JWTPayload {
  challenge: string;
  mode: 'register' | 'login' | 'add';
  userId?: string;
  name?: string; // sign-up: the name and terms acceptance given before creating the passkey
  terms?: boolean;
}

export async function setChallenge(state: ChallengeState) {
  const token = await sign(state, '5m');
  (await cookies()).set(CHALLENGE_COOKIE, token, await cookieOptions(300));
}

export async function takeChallenge(): Promise<ChallengeState | null> {
  const jar = await cookies();
  const state = await verify<ChallengeState>(jar.get(CHALLENGE_COOKIE)?.value);
  jar.delete(CHALLENGE_COOKIE);
  return state;
}

// ---------- origin / relying party ----------

/** Public origin of the app, e.g. https://partyhub.example. Uses APP_URL if set, else the request headers. */
export async function getOrigin(): Promise<string> {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, '');
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000';
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https');
  return `${proto}://${host}`;
}

export async function getRelyingParty() {
  const origin = await getOrigin();
  return { origin, rpID: process.env.WEBAUTHN_RP_ID || new URL(origin).hostname, rpName: 'PartyHub' };
}
