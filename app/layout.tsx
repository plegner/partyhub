import type { Metadata } from 'next';
import Link from 'next/link';
import { Ubuntu } from 'next/font/google';
import { getCurrentUser } from '@/lib/auth';
import './globals.css';

const ubuntu = Ubuntu({
  variable: '--font-ubuntu',
  weight: ['400', '500', '700'],
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'PartyHub',
  description: 'Calendar of LGBTQ+ friendly and techno events in London and the UK.',
  icons: { icon: '/disco-ball.svg' },
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await getCurrentUser();
  return (
    <html lang="en-GB">
      <body className={ubuntu.variable}>
        <header className="site-header">
          <Link href="/" className="brand">
            <img src="/disco-ball.svg" alt="" width={36} height={36} />
            <span>PartyHub</span>
          </Link>
          <nav>
            {user ? (
              <>
                <Link href="/">Calendar</Link>
                <Link href="/friends">Friends</Link>
                <Link href="/account" title={user.email}>
                  {user.name}
                </Link>
              </>
            ) : (
              <Link href="/login" className="button primary small">
                Sign in
              </Link>
            )}
          </nav>
        </header>
        {children}
      </body>
    </html>
  );
}
