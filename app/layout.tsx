import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Rubik } from 'next/font/google';
import { Analytics } from "@vercel/analytics/next"
import { getSessionUser, isOnboarded } from '@/lib/auth';
import HeaderNav from './components/HeaderNav';
import Onboarding from './components/Onboarding';
import Providers from './components/Providers';
import { Link } from './components/ui';
import './globals.css';

// Variable font: every weight from 300 to 900 comes from one file.
const rubik = Rubik({
  variable: '--font-rubik',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'PartyHub',
  description: 'Calendar of LGBTQ+ friendly and techno events.',
  icons: { icon: '/disco-ball.svg' },
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await getSessionUser();
  const member = user && isOnboarded(user) ? user : null;
  return (
    <html lang="en-GB">
      <body className={rubik.variable}>
        <Analytics/>
        <Providers>
        <header className="flex items-center justify-between gap-4 border-b border-white/10 px-4 py-2.5 md:px-6 md:py-3">
          <Link href="/" className="flex items-center gap-2.5 text-xl font-bold no-underline!">
            <img src="/disco-ball.svg" alt="" width={36} height={36} />
            <span>PartyHub</span>
          </Link>
          <Suspense>
            <HeaderNav userName={member?.name ?? null} />
          </Suspense>
        </header>
        {children}
        {user && !member && <Onboarding name={user.name} />}
        </Providers>
      </body>
    </html>
  );
}
