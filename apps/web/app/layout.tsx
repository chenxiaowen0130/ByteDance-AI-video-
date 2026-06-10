import type { Metadata } from 'next';
import './globals.css';
import { ToastContainer } from '@/components/ui/toast';
import { QueryProvider } from '@/providers/query-provider';
import { AuthInitializer } from '@/components/auth/auth-initializer';

export const metadata: Metadata = {
  title: 'AI Video Studio',
  description: 'AI Native Video Project Runtime',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body>
        <QueryProvider>
          <AuthInitializer>
            {children}
          </AuthInitializer>
          <ToastContainer />
        </QueryProvider>
      </body>
    </html>
  );
}
