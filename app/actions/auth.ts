'use server';

import { randomUUID, randomBytes } from 'node:crypto';
import { Binary } from 'mongodb';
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
import { revalidatePath } from 'next/cache';
import { getDb } from '@/lib/db';
import {
  clearSession,
  getCurrentUser,
  getSessionUser,
  getRelyingParty,
  setChallenge,
  setSession,
  takeChallenge,
} from '@/lib/auth';

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

// Passkeys must be discoverable, since sign-in doesn't ask for a username.
const AUTH_SELECTION = { residentKey: 'required', requireResidentKey: true, userVerification: 'preferred' } as const;

/** Sign in with any passkey saved on this device or synced to the user's account (no username needed). */
export async function beginLogin(): Promise<Result<PublicKeyCredentialRequestOptionsJSON>> {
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
  // A discoverable passkey reports the account it belongs to; it must match the stored credential.
  const userHandle = response.response?.userHandle;
  if (userHandle && userHandle !== Buffer.from(key.userId).toString('base64url')) {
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
  revalidatePath('/', 'layout');
  return { ok: true, data: null };
}

/**
 * Creates a new account with a fresh passkey. With a name (and accepted terms) from the sign-in dialog the account is
 * ready straight away; without them the user picks a name and accepts the terms right afterwards (see completeSignUp).
 */
export async function beginRegistration(rawName?: string, acceptTerms?: boolean): Promise<Result<PublicKeyCredentialCreationOptionsJSON>> {
  const userId = randomUUID();
  const rp = await getRelyingParty();
  const name = String(rawName ?? '').trim().slice(0, 60);
  const label = name ? `${name} (PartyHub)` : `PartyHub account (${new Date().toISOString().slice(0, 10)})`;
  const options = await generateRegistrationOptions({
    rpName: rp.rpName,
    rpID: rp.rpID,
    userName: label,
    userDisplayName: name || label,
    userID: new TextEncoder().encode(userId),
    attestationType: 'none',
    authenticatorSelection: AUTH_SELECTION,
  });
  await setChallenge({
    challenge: options.challenge,
    mode: 'register',
    userId,
    ...(name ? { name } : {}),
    ...(name && acceptTerms === true ? { terms: true } : {}),
  });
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
    userName: user.name,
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
    await users.insertOne({
      _id: state.userId,
      name: state.name ?? '',
      ...(state.terms ? { termsAcceptedAt: new Date() } : {}),
      calendarToken: randomBytes(24).toString('base64url'),
      createdAt: new Date(),
    });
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
  if (state.mode === 'register') {
    await setSession(state.userId);
    revalidatePath('/', 'layout');
  }
  return { ok: true, data: null };
}

/** Finishes sign-up: sets the display name and records acceptance of the terms. */
export async function completeSignUp(
  rawName: string,
  acceptTerms: boolean,
): Promise<Result<{ userIdBase64: string; name: string; rpID: string }>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: 'Please sign in first.' };
  const name = String(rawName ?? '').trim().slice(0, 60);
  if (!name) return { ok: false, error: 'Please tell us your name.' };
  if (acceptTerms !== true) return { ok: false, error: 'Please accept the terms and conditions to continue.' };
  const { users } = await getDb();
  await users.updateOne({ _id: user._id }, { $set: { name, termsAcceptedAt: user.termsAcceptedAt ?? new Date() } });
  revalidatePath('/', 'layout');
  const rp = await getRelyingParty();
  return { ok: true, data: { userIdBase64: Buffer.from(user._id).toString('base64url'), name, rpID: rp.rpID } };
}

export async function signOut() {
  await clearSession();
  revalidatePath('/', 'layout');
}
