import { redirect } from 'next/navigation';
import { getCurrentUser, safeNext } from '@/lib/auth';
import LoginForm from './LoginForm';

export const metadata = { title: 'Sign in · PartyHub' };

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const { next } = await searchParams;
  const target = safeNext(typeof next === 'string' ? next : undefined);
  if (await getCurrentUser()) redirect(target);
  return (
    <main className="narrow">
      <h1>Sign in</h1>
      <p className="muted">
        PartyHub uses passkeys: your phone or computer unlocks your account with your fingerprint, face or screen lock. No
        passwords.
      </p>
      <LoginForm next={target} />
    </main>
  );
}
