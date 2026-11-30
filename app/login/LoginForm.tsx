'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { WebAuthnError, browserSupportsWebAuthn, startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { beginDiscoverableLogin, beginEmail, beginRegistration, finishLogin, finishRegistration } from './actions';

function describe(err: unknown) {
  if (err instanceof WebAuthnError && err.code === 'ERROR_CEREMONY_ABORTED') return 'Cancelled.';
  if (err instanceof Error && err.name === 'NotAllowedError') return 'The passkey prompt was cancelled or timed out.';
  if (err instanceof WebAuthnError && err.code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED') {
    return 'This device already has a passkey for this account.';
  }
  return err instanceof Error ? err.message : 'Something went wrong.';
}

export default function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [step, setStep] = useState<'email' | 'register'>('email');
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  function done() {
    router.replace(next);
    router.refresh();
  }

  function guard(fn: () => Promise<void>) {
    setError('');
    if (!browserSupportsWebAuthn()) {
      setError('This browser does not support passkeys.');
      return;
    }
    startTransition(async () => {
      try {
        await fn();
      } catch (err) {
        setError(describe(err));
      }
    });
  }

  const submitEmail = () =>
    guard(async () => {
      const res = await beginEmail(email);
      if (!res.ok) return setError(res.error);
      if (res.data.mode === 'register') return setStep('register');
      const response = await startAuthentication({ optionsJSON: res.data.options });
      const fin = await finishLogin(response);
      if (!fin.ok) return setError(fin.error);
      done();
    });

  const submitRegistration = () =>
    guard(async () => {
      const res = await beginRegistration(email, name);
      if (!res.ok) return setError(res.error);
      const response = await startRegistration({ optionsJSON: res.data });
      const fin = await finishRegistration(response);
      if (!fin.ok) return setError(fin.error);
      done();
    });

  const discoverable = () =>
    guard(async () => {
      const res = await beginDiscoverableLogin();
      if (!res.ok) return setError(res.error);
      const response = await startAuthentication({ optionsJSON: res.data });
      const fin = await finishLogin(response);
      if (!fin.ok) return setError(fin.error);
      done();
    });

  return (
    <div className="login">
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (step === 'email') submitEmail();
          else submitRegistration();
        }}
      >
        <label>
          Email
          <input
            type="email"
            required
            autoComplete="username webauthn"
            value={email}
            readOnly={step === 'register'}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        {step === 'register' && (
          <>
            <p className="muted">Welcome! Looks like you&apos;re new here. What should your friends see as your name?</p>
            <label>
              Your name
              <input required autoFocus maxLength={60} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
          </>
        )}
        <button type="submit" className="button primary" disabled={pending}>
          {pending ? 'Waiting for passkey…' : step === 'email' ? 'Continue' : 'Create account with a passkey'}
        </button>
        {step === 'register' && (
          <button type="button" className="button subtle" onClick={() => setStep('email')}>
            Use a different email
          </button>
        )}
      </form>
      {step === 'email' && (
        <>
          <div className="divider">or</div>
          <button type="button" className="button" disabled={pending} onClick={discoverable}>
            🔑 Sign in with a saved passkey
          </button>
        </>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
