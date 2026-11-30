'use server';

import { randomUUID, randomBytes } from 'node:crypto';
import { Binary, MongoServerError } from 'mongodb';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { getDb } from '@/lib/db';
import {
  clearSession,
  getCurrentUser,
  getRelyingParty,
  isValidEmail,
  normaliseEmail,
  setChallenge,
  setSession,
  takeChallenge,
} from '@/lib/auth';

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

const AUTH_SELECTION = { residentKey: 'preferred', userVerification: 'preferred' } as const;

/** Step 1: the user typed their email. Tells the client whether to sign in or create an account. */
export async function beginEmail(
  rawEmail: string,
): Promise<Result<{ mode: 'login'; options: PublicKeyCredentialRequestOptionsJSON } | { mode: 'register' }>> {
  const email = normaliseEmail(String(rawEmail ?? ''));
  if (!isValidEmail(email)) return { ok: false, error: 'Please enter a valid email address.' };
  const { users, passkeys } = await getDb();
  const user = await users.findOne({ email });
  const keys = user ? await passkeys.find({ userId: user._id }).toArray() : [];
  if (!user || keys.length === 0) return { ok: true, data: { mode: 'register' } };

  const rp = await getRelyingParty();
  const options = await generateAuthenticationOptions({
    rpID: rp.rpID,
    userVerification: 'preferred',
    allowCredentials: keys.map((k) => ({ id: k._id, transports: k.transports })),
  });
  await setChallenge({ challenge: options.challenge, mode: 'login', userId: user._id });
  return { ok: true, data: { mode: 'login', options } };
}

/** Sign in with any passkey saved on this device, without typing an email. */
export async function beginDiscoverableLogin(): Promise<Result<PublicKeyCredentialRequestOptionsJSON>> {
  const rp = await getRelyingParty();
  const options = await generateAuthenticationOptions({ rpID: rp.rpID, userVerification: 'preferred' });
  await setChallenge({ challenge: options.challenge, mode: 'login' });
  return { ok: true, data: options };
}

export async function finishLogin(response: AuthenticationResponseJSON): Promise<Result<null>> {
  const state = await takeChallenge();
  if (!state || state.mode !== 'login') return { ok: false, error: 'Sign-in timed out. Please try again.' };
  const { passkeys } = await getDb();
  const key = await passkeys.findOne({ _id: String(response?.id ?? '') });
  if (!key || (state.userId && key.userId !== state.userId)) {
    return { ok: false, error: 'This passkey is not registered with PartyHub.' };
  }
  const rp = await getRelyingParty();
  try {
    const { verified, authenticationInfo } = await verifyAuthenticationResponse({
      response,
      expectedChallenge: state.challenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.rpID,
      credential: { id: key._id, publicKey: new Uint8Array(key.publicKey.buffer), counter: key.counter, transports: key.transports },
    });
    if (!verified) return { ok: false, error: 'Passkey could not be verified.' };
    await passkeys.updateOne(
      { _id: key._id },
      { $set: { counter: authenticationInfo.newCounter, lastUsedAt: new Date() } },
    );
  } catch (err) {
    return { ok: false, error: `Passkey could not be verified: ${(err as Error).message}` };
  }
  await setSession(key.userId);
  return { ok: true, data: null };
}

/** Step 2 for new accounts: create a passkey for a new user. */
export async function beginRegistration(
  rawEmail: string,
  rawName: string,
): Promise<Result<PublicKeyCredentialCreationOptionsJSON>> {
  const email = normaliseEmail(String(rawEmail ?? ''));
  const name = String(rawName ?? '').trim().slice(0, 60);
  if (!isValidEmail(email)) return { ok: false, error: 'Please enter a valid email address.' };
  if (!name) return { ok: false, error: 'Please tell us your name.' };
  const { users, passkeys } = await getDb();
  const existing = await users.findOne({ email });
  if (existing && (await passkeys.countDocuments({ userId: existing._id })) > 0) {
    return { ok: false, error: 'An account with this email already exists. Sign in with your passkey instead.' };
  }
  const userId = existing?._id ?? randomUUID();
  const rp = await getRelyingParty();
  const options = await generateRegistrationOptions({
    rpName: rp.rpName,
    rpID: rp.rpID,
    userName: email,
    userDisplayName: name,
    userID: new TextEncoder().encode(userId),
    attestationType: 'none',
    authenticatorSelection: AUTH_SELECTION,
  });
  await setChallenge({ challenge: options.challenge, mode: 'register', userId, email, name });
  return { ok: true, data: options };
}

/** Adds another passkey (e.g. a second device) to the signed-in account. */
export async function beginAddPasskey(): Promise<Result<PublicKeyCredentialCreationOptionsJSON>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  const { passkeys } = await getDb();
  const keys = await passkeys.find({ userId: user._id }).toArray();
  const rp = await getRelyingParty();
  const options = await generateRegistrationOptions({
    rpName: rp.rpName,
    rpID: rp.rpID,
    userName: user.email,
    userDisplayName: user.name,
    userID: new TextEncoder().encode(user._id),
    attestationType: 'none',
    excludeCredentials: keys.map((k) => ({ id: k._id, transports: k.transports })),
    authenticatorSelection: AUTH_SELECTION,
  });
  await setChallenge({ challenge: options.challenge, mode: 'add', userId: user._id });
  return { ok: true, data: options };
}

export async function finishRegistration(response: RegistrationResponseJSON): Promise<Result<null>> {
  const state = await takeChallenge();
  if (!state || (state.mode !== 'register' && state.mode !== 'add') || !state.userId) {
    return { ok: false, error: 'Passkey setup timed out. Please try again.' };
  }
  if (state.mode === 'add') {
    const user = await getCurrentUser();
    if (!user || user._id !== state.userId) return { ok: false, error: 'Please sign in first.' };
  }
  const rp = await getRelyingParty();
  let info;
  try {
    const result = await verifyRegistrationResponse({
      response,
      expectedChallenge: state.challenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.rpID,
    });
    if (!result.verified) return { ok: false, error: 'Passkey could not be verified.' };
    info = result.registrationInfo;
  } catch (err) {
    return { ok: false, error: `Passkey could not be verified: ${(err as Error).message}` };
  }

  const { users, passkeys } = await getDb();
  if (state.mode === 'register') {
    try {
      await users.updateOne(
        { _id: state.userId },
        {
          $setOnInsert: {
            email: state.email!,
            name: state.name!,
            calendarToken: randomBytes(24).toString('base64url'),
            createdAt: new Date(),
          },
        },
        { upsert: true },
      );
    } catch (err) {
      if (err instanceof MongoServerError && err.code === 11000) {
        return { ok: false, error: 'An account with this email already exists. Sign in with your passkey instead.' };
      }
      throw err;
    }
    // Someone else may have finished registering this email first.
    if ((await passkeys.countDocuments({ userId: state.userId })) > 0) {
      return { ok: false, error: 'An account with this email already exists. Sign in with your passkey instead.' };
    }
  }

  await passkeys.insertOne({
    _id: info.credential.id,
    userId: state.userId,
    publicKey: new Binary(info.credential.publicKey),
    counter: info.credential.counter,
    transports: info.credential.transports,
    deviceType: info.credentialDeviceType,
    backedUp: info.credentialBackedUp,
    createdAt: new Date(),
  });
  if (state.mode === 'register') await setSession(state.userId);
  return { ok: true, data: null };
}

export async function signOut() {
  await clearSession();
}
