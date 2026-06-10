'use client';

import { useState, useEffect } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { useRouter } from 'next/navigation';
import { adminApi } from '@/lib/api';

export default function AdminPage() {
  const { user } = useAuthStore();
  const router = useRouter();
  const [dashboard, setDashboard] = useState<Awaited<ReturnType<typeof adminApi.getDashboard>> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user && user.role !== 'admin') {
      router.push('/');
      return;
    }

    async function load() {
      try {
        const data = await adminApi.getDashboard();
        setDashboard(data);
      } catch { /* ignore */ }
      setLoading(false);
    }
    load();
  }, [user, router]);

  const feedbacks = dashboard?.recentFeedback || [];
  const stats = {
    totalUsers: dashboard?.totalUsers ?? 0,
    totalVideos: dashboard?.totalVideos ?? 0,
    avgRating: dashboard?.avgRating ?? 0,
    mrr: dashboard?.mrr ?? 0,
    activeSubscriptions: dashboard?.activeSubscriptions ?? 0,
  };

  if (loading) {
    return <div className="min-h-screen bg-gray-950 flex items-center justify-center">
      <div className="text-gray-400 animate-pulse">Loading admin panel...</div>
    </div>;
  }

  const ratingDist = feedbacks.reduce((acc, f) => {
    acc[f.rating] = (acc[f.rating] || 0) + 1;
    return acc;
  }, {} as Record<number, number>);

  return (
    <div className="min-h-screen bg-gray-950">
      <div className="max-w-6xl mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold text-white mb-8">Admin Dashboard</h1>

        {/* Stats cards */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-8">
          {[
            { label: 'Total Users', value: stats.totalUsers || '—' },
            { label: 'Total Videos', value: stats.totalVideos || '—' },
            { label: 'Avg Rating', value: stats.avgRating > 0 ? `${stats.avgRating}/5` : '—' },
            { label: 'Active Subs', value: stats.activeSubscriptions || '—' },
            { label: 'MRR', value: stats.mrr > 0 ? `$${(stats.mrr / 100).toFixed(0)}` : '$0' },
          ].map((card) => (
            <div key={card.label} className="bg-gray-900 rounded-xl border border-gray-800 p-4">
              <p className="text-sm text-gray-400">{card.label}</p>
              <p className="text-2xl font-bold text-white mt-1">{card.value}</p>
            </div>
          ))}
        </div>

        {/* Rating distribution */}
        <div className="bg-gray-900 rounded-xl border border-gray-800 p-6 mb-8">
          <h2 className="text-lg font-semibold text-white mb-4">Rating Distribution</h2>
          <div className="flex items-end gap-4 h-32">
            {[1, 2, 3, 4, 5].map((rating) => {
              const count = ratingDist[rating] || 0;
              const maxCount = Math.max(...Object.values(ratingDist), 1);
              const height = (count / maxCount) * 100;
              return (
                <div key={rating} className="flex-1 flex flex-col items-center gap-1">
                  <span className="text-xs text-gray-400">{count}</span>
                  <div
                    className="w-full bg-blue-600 rounded-t transition-all"
                    style={{ height: `${Math.max(height, 4)}%` }}
                  />
                  <span className="text-xs text-gray-500">{rating}★</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent feedback */}
        <div className="bg-gray-900 rounded-xl border border-gray-800 p-6">
          <h2 className="text-lg font-semibold text-white mb-4">Recent Feedback</h2>
          <div className="space-y-2">
            {feedbacks.slice(0, 20).map((f) => (
              <div key={f.id} className="flex items-center gap-3 py-2 border-b border-gray-800 last:border-0">
                <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                  f.rating >= 4 ? 'bg-green-900/40 text-green-400' :
                  f.rating >= 3 ? 'bg-yellow-900/40 text-yellow-400' :
                  'bg-red-900/40 text-red-400'
                }`}>
                  {f.rating}★
                </span>
                <span className="text-sm text-gray-300 flex-1 truncate">
                  {f.reason || '(no comment)'}
                </span>
                {f.category && (
                  <span className="text-xs text-gray-500 bg-gray-800 px-2 py-0.5 rounded">
                    {f.category}
                  </span>
                )}
                <span className="text-xs text-gray-600">
                  {new Date(f.createdAt).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
