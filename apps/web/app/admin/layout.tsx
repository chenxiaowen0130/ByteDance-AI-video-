'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuthStore } from '@/stores/auth-store';

const ADMIN_NAV = [
  { href: '/admin', label: 'Dashboard' },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user } = useAuthStore();

  if (user?.role !== 'admin') {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-xl font-bold text-white mb-2">Access Denied</h1>
          <p className="text-gray-400 mb-4">You need admin privileges to view this page.</p>
          <Link href="/" className="text-blue-400 hover:text-blue-300 text-sm">
            Back to Studio
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950">
      <div className="flex items-center gap-6 px-6 py-3 border-b border-gray-800 bg-gray-900/50">
        <Link href="/admin" className="text-sm font-semibold text-white">
          Admin
        </Link>
        <nav className="flex gap-2">
          {ADMIN_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`px-3 py-1.5 rounded text-sm transition-colors ${
                pathname === item.href
                  ? 'bg-gray-800 text-white'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="flex-1" />
        <Link href="/" className="text-sm text-gray-400 hover:text-white transition-colors">
          Studio
        </Link>
      </div>
      <main>{children}</main>
    </div>
  );
}
