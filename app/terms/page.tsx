export const metadata = { title: 'Terms and conditions · PartyHub' };

// TODO: replace with the real terms before launch.
export default function TermsPage() {
  return (
    <main className="mx-auto max-w-[720px] px-4 pt-8 pb-16 md:px-6 [&>*+*]:mt-3">
      <h1>Terms and conditions</h1>
      <p className="text-white/65">Placeholder: these terms have not been written yet.</p>
      <h2>Using PartyHub</h2>
      <p>
        PartyHub is a calendar for finding parties and planning them with friends. Be respectful: only add events you have
        the right to share, and don&apos;t post anything illegal, hateful or misleading.
      </p>
      <h2>Your data</h2>
      <p>
        We store your display name, your passkeys&apos; public keys, the events you add and your responses, friends and
        groups. We don&apos;t store passwords or email addresses. Friends you add can see your name and your responses to
        events they can see.
      </p>
      <h2>Events</h2>
      <p>
        Event details come from users and organisers. Always check times, prices and ticket details with the organiser.
      </p>
    </main>
  );
}
