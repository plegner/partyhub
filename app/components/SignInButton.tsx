'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import {
  WebAuthnAbortService,
  WebAuthnError,
  browserSupportsWebAuthn,
  browserSupportsWebAuthnAutofill,
  startAuthentication,
  startRegistration,
} from '@simplewebauthn/browser';
import { beginLogin, beginRegistration, finishLogin, finishRegistration } from '@/app/actions/auth';
import { Button as AriaButton } from 'react-aria-components';
import { Button, Checkbox, Link, Modal, TextField } from './ui';
import { button, cx, errorText, muted, stack } from '@/lib/ui';

/** Set once this browser has signed in or created an account, so "Sign in" can go straight to the passkey prompt. */
const KNOWN = 'partyhub:passkey';

function knownDevice() {
  try {
    return localStorage.getItem(KNOWN) === '1';
  } catch {
    return false;
  }
}

function rememberDevice() {
  try {
    localStorage.setItem(KNOWN, '1');
  } catch {
    /* storage unavailable: the dialog still works */
  }
}

function cancelled(err: unknown) {
  return (
    (err instanceof WebAuthnError && err.code === 'ERROR_CEREMONY_ABORTED') ||
    (err instanceof Error && (err.name === 'NotAllowedError' || err.name === 'AbortError'))
  );
}

/**
 * One button for signing in and signing up.
 *
 * On a browser that has used PartyHub before, it opens the passkey prompt straight away, and falls back to the dialog
 * if no passkey is picked. Anywhere else it opens the dialog first, so people without a passkey never see the
 * browser's "Scan QR code / Use security key" sheet. In the dialog, new people type their name and create an account
 * in one step. Returning people pick their passkey from the name field's autofill (where the browser supports it) or
 * press "Sign in with a passkey".
 */
export default function SignInButton({ className = button('primary', 'sm'), label = 'Sign in' }: { className?: string; label?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();
  const [autofill, setAutofill] = useState(false);
  const openRef = useRef(false);
  openRef.current = open;

  useEffect(() => {
    browserSupportsWebAuthnAutofill().then(setAutofill, () => setAutofill(false));
  }, []);

  function done() {
    rememberDevice();
    setOpen(false);
    router.refresh();
  }

  /** Offers saved passkeys in the name field's autofill while the dialog is open. Silently does nothing if unsupported. */
  async function listenForAutofill() {
    if (!(await browserSupportsWebAuthnAutofill())) return;
    try {
      const options = await beginLogin();
      if (!options.ok || !openRef.current) return;
      const res = await finishLogin(await startAuthentication({ optionsJSON: options.data, useBrowserAutofill: true }));
      if (res.ok) done();
      else {
        setError(res.error);
        if (openRef.current) listenForAutofill();
      }
    } catch {
      /* aborted (another prompt started or the dialog closed) */
    }
  }

  useEffect(() => {
    if (!open) return;
    listenForAutofill();
    return () => WebAuthnAbortService.cancelCeremony();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function signIn(fromDialog: boolean) {
    setError('');
    if (!browserSupportsWebAuthn()) {
      setError('This browser does not support passkeys.');
      setOpen(true);
      return;
    }
    startTransition(async () => {
      try {
        const options = await beginLogin();
        if (!options.ok) throw new Error(options.error);
        const res = await finishLogin(await startAuthentication({ optionsJSON: options.data }));
        if (!res.ok) {
          setError(res.error);
          setOpen(true);
        } else done();
      } catch (err) {
        if (!cancelled(err)) setError(err instanceof Error ? err.message : 'Something went wrong.');
        setOpen(true);
      }
      if (fromDialog && openRef.current) listenForAutofill();
    });
  }

  function signUp() {
    setError('');
    startTransition(async () => {
      try {
        const options = await beginRegistration(name, accepted);
        if (!options.ok) throw new Error(options.error);
        const res = await finishRegistration(await startRegistration({ optionsJSON: options.data }));
        if (!res.ok) setError(res.error);
        else return done();
      } catch (err) {
        setError(cancelled(err) ? 'Passkey creation was cancelled.' : err instanceof Error ? err.message : 'Something went wrong.');
      }
      if (openRef.current) listenForAutofill();
    });
  }

  return (
    <>
      <AriaButton
        className={className}
        isDisabled={pending}
        onPress={() => {
          setError('');
          if (knownDevice() && browserSupportsWebAuthn()) signIn(false);
          else setOpen(true);
        }}
      >
        {label}
      </AriaButton>
      {open && (
        <Modal title="Welcome to PartyHub" onClose={() => setOpen(false)}>
          <form
            className={stack}
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim() && accepted) signUp();
            }}
          >
            <p>
              New here? Enter your name to create an account. Your device saves a passkey that you unlock with your
              fingerprint or face. (No email or password needed.)
            </p>
            <TextField
              label="Your name"
              description={autofill ? 'Saved passkeys also show up as suggestions here.' : undefined}
              autoFocus
              maxLength={60}
              autoComplete="username webauthn"
              value={name}
              onChange={setName}
            />
            <Checkbox isSelected={accepted} onChange={setAccepted}>
              <span>
                I accept the{' '}
                <Link href="/terms" target="_blank" rel="noopener noreferrer">
                  terms and conditions
                </Link>
              </span>
            </Checkbox>
            {error && <p className={errorText}>{error}</p>}
            <Button type="submit" variant="primary" isDisabled={pending || !name.trim() || !accepted}>
              {pending ? 'Waiting for your passkey…' : 'Create account'}
            </Button>
            <p className={cx(muted, 'text-center text-sm')}>Already have an account?</p>
            <Button isDisabled={pending} onPress={() => signIn(true)}>
              Sign in with a passkey
            </Button>
          </form>
        </Modal>
      )}
    </>
  );
}
