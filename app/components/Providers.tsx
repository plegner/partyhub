'use client';

import { useRouter } from 'next/navigation';
import { I18nProvider, RouterProvider } from 'react-aria-components';

declare module 'react-aria-components' {
  interface RouterConfig {
    routerOptions: NonNullable<Parameters<ReturnType<typeof useRouter>['push']>[1]>;
  }
}

/** Lets React Aria links use Next's client-side navigation, and formats dates and times the British way (24-hour). */
export default function Providers({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  return (
    <RouterProvider navigate={router.push}>
      <I18nProvider locale="en-GB">{children}</I18nProvider>
    </RouterProvider>
  );
}
