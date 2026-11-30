'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { WebAuthnError, browserSupportsWebAuthn, startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { beginLogin, beginRegistration, finishLogin, finishRegistration } from './actions';

function describe(err: unknown) {
  if (err instanceof WebAuthnError && err.code === 'ERROR_CEREMONY_ABORTED') return 'Cancelled.';
  if (err instanceof Error && err.name === 'NotAllowedError') return 'The passkey prompt was cancelled or timed out.';
  return err instanceof Error ? err.message : 'Something went wrong.';
}

export default function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  function guard(fn: () => Promise<string | void>) {
    setError('');
    if (!browserSupportsWebAuthn()) {
      setError('This browser does not support passkeys.');
      return;
    }
    startTransition(async () => {
      try {
        const err = await fn();
        if (err) return setError(err);
        router.replace(next);
        router.refresh();
      } catch (e) {
        setError(describe(e));
      }
    });
  }

  const signIn = () =>
    guard(async () => {
      const res = await beginLogin();
      if (!res.ok) return res.error;
      const fin = await finishLogin(await startAuthentication({ optionsJSON: res.data }));
      if (!fin.ok) return fin.error;
    });

  const register = () =>
    guard(async () => {
      const res = await beginRegistration(name);
      if (!res.ok) return res.error;
      const fin = await finishRegistration(await startRegistration({ optionsJSON: res.data }));
      if (!fin.ok) return fin.error;
    });

  return (
    <div className="login">
      <button type="button" className="button primary" disabled={pending} onClick={signIn}>
        🔑 Sign in with your passkey
      </button>

      <div className="divider">New to PartyHub?</div>

      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          register();
        }}
      >
        <label>
          Your name
          <input
            required
            maxLength={60}
            autoComplete="name"
            placeholder="What your friends call you"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <button type="submit" className="button" disabled={pending}>
          Create account with a passkey
        </button>
      </form>

      {pending && <p className="muted">Waiting for your passkey…</p>}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
