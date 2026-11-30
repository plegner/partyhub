'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { WebAuthnError, browserSupportsWebAuthn, startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { beginLogin, beginRegistration, finishLogin, finishRegistration } from '@/app/actions/auth';
import { Button as AriaButton } from 'react-aria-components';
import { Button, Modal } from './ui';
import { button, errorText, stack } from '@/lib/ui';

function cancelled(err: unknown) {
  return (
    (err instanceof WebAuthnError && err.code === 'ERROR_CEREMONY_ABORTED') ||
    (err instanceof Error && (err.name === 'NotAllowedError' || err.name === 'AbortError'))
  );
}

/**
 * One button for signing in and signing up. It first asks the browser for an existing PartyHub passkey. If none is
 * used (the user has none, or dismissed the prompt), it offers to create a new account with a new passkey. Browsers
 * can't do both in one prompt, and Safari needs a fresh click before the second one.
 */
export default function SignInButton({ className = button('primary', 'sm'), label = 'Sign in' }: { className?: string; label?: string }) {
  const router = useRouter();
  const [offer, setOffer] = useState(false);
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  function signIn() {
    setError('');
    if (!browserSupportsWebAuthn()) {
      setError('This browser does not support passkeys.');
      setOffer(true);
      return;
    }
    startTransition(async () => {
      try {
        const options = await beginLogin();
        if (!options.ok) throw new Error(options.error);
        const res = await finishLogin(await startAuthentication({ optionsJSON: options.data }));
        if (!res.ok) {
          setError(res.error);
          setOffer(true);
          return;
        }
        setOffer(false);
        router.refresh();
      } catch (err) {
        if (!cancelled(err)) setError(err instanceof Error ? err.message : 'Something went wrong.');
        setOffer(true);
      }
    });
  }

  function signUp() {
    setError('');
    startTransition(async () => {
      try {
        const options = await beginRegistration();
        if (!options.ok) throw new Error(options.error);
        const res = await finishRegistration(await startRegistration({ optionsJSON: options.data }));
        if (!res.ok) return setError(res.error);
        setOffer(false);
        router.refresh(); // the layout now shows the name + terms step
      } catch (err) {
        setError(cancelled(err) ? 'Passkey creation was cancelled.' : err instanceof Error ? err.message : 'Something went wrong.');
      }
    });
  }

  return (
    <>
      <AriaButton className={className} isDisabled={pending} onPress={signIn}>
        {label}
      </AriaButton>
      {offer && (
        <Modal title="Welcome to PartyHub" onClose={() => setOffer(false)}>
          <div className={stack}>
            <p>
              No PartyHub passkey was used. If you&apos;re new here, create an account: your device will save a passkey, and you
              unlock it with your fingerprint, face or screen lock. No email or password needed.
            </p>
            {error && <p className={errorText}>{error}</p>}
            <Button variant="primary" isDisabled={pending} onPress={signUp}>
              {pending ? 'Waiting for your passkey…' : 'Create a new account'}
            </Button>
            <Button isDisabled={pending} onPress={signIn}>
              I already have an account, try again
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
