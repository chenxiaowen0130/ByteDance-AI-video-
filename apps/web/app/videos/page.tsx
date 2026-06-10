'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { renderApi, type ServerRenderJob } from '@/lib/api';

const STATUS_COLORS: Record<ServerRenderJob['status'], string> = {
  queued: 'bg-yellow-900/40 text-yellow-300 border-yellow-800',
  running: 'bg-blue-900/40 text-blue-300 border-blue-800',
  completed: 'bg-green-900/40 text-green-300 border-green-800',
  failed: 'bg-red-900/40 text-red-300 border-red-800',
  cancelled: 'bg-gray-800 text-gray-400 border-gray-700',
};

export default function VideosPage() {
  const [jobs, setJobs] = useState<ServerRenderJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState<string | null>(null);

  const load = useCallback(async () => {
    const data = await renderApi.listJobs(50);
    setJobs(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Poll while any jobs are running or queued
  useEffect(() => {
    const hasActive = jobs.some((j) => j.status === 'running' || j.status === 'queued');
    if (!hasActive) return;
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, [jobs, load]);

  const handleRetry = async (jobId: string) => {
    setRetrying(jobId);
    try {
      await renderApi.retryJob(jobId);
      await load();
    } catch {
      // retry failed — just reload
      await load();
    } finally {
      setRetrying(null);
    }
  };

  return (
    <div className="min-h-screen bg-gray-950 text-white p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">My Videos</h1>
            <p className="text-sm text-gray-400 mt-1">Your render history and downloads</p>
          </div>
          <Link
            href="/"
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors"
          >
            ← Back to Studio
          </Link>
        </div>

        {loading ? (
          <div className="text-gray-400 animate-pulse">Loading render history…</div>
        ) : jobs.length === 0 ? (
          <div className="bg-gray-900 rounded-xl border border-gray-800 p-12 text-center">
            <p className="text-gray-400 text-lg mb-2">No renders yet</p>
            <p className="text-gray-600 text-sm">
              Rendered videos will appear here. Go to the Studio to start your first render.
            </p>
            <Link
              href="/"
              className="inline-block mt-4 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm rounded-lg transition-colors"
            >
              Open Studio
            </Link>
          </div>
        ) : (
          <div className="bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="border-b border-gray-800">
                <tr className="text-gray-400 text-xs uppercase tracking-wider">
                  <th className="text-left px-4 py-3">Job ID</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-left px-4 py-3">Resolution</th>
                  <th className="text-left px-4 py-3">Progress</th>
                  <th className="text-left px-4 py-3">Created</th>
                  <th className="text-left px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((job) => (
                  <tr key={job.id} className="border-b border-gray-800/60 last:border-0 hover:bg-gray-800/30 transition-colors">
                    <td className="px-4 py-3 font-mono text-gray-300">
                      {job.id.slice(0, 8)}…
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded text-xs border font-medium ${STATUS_COLORS[job.status]}`}
                      >
                        {job.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-300">
                      {job.outputResolution || '—'}
                    </td>
                    <td className="px-4 py-3">
                      {job.status === 'running' ? (
                        <div className="flex items-center gap-2">
                          <div className="w-24 bg-gray-800 rounded-full h-1.5">
                            <div
                              className="bg-blue-500 rounded-full h-1.5 transition-all"
                              style={{ width: `${Math.round(job.progress * 100)}%` }}
                            />
                          </div>
                          <span className="text-gray-400 text-xs">
                            {Math.round(job.progress * 100)}%
                          </span>
                        </div>
                      ) : job.status === 'completed' ? (
                        <span className="text-green-400 text-xs">100%</span>
                      ) : (
                        <span className="text-gray-600 text-xs">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-400 text-xs">
                      {new Date(job.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {job.status === 'completed' && job.publicUrl ? (
                          <a
                            href={job.publicUrl}
                            download
                            className="px-3 py-1 bg-green-700 hover:bg-green-600 text-white text-xs rounded transition-colors"
                          >
                            Download
                          </a>
                        ) : null}
                        {(job.status === 'failed' || job.status === 'cancelled') && (
                          <button
                            onClick={() => handleRetry(job.id)}
                            disabled={retrying === job.id}
                            className="px-3 py-1 bg-gray-700 hover:bg-gray-600 disabled:opacity-50 text-white text-xs rounded transition-colors"
                          >
                            {retrying === job.id ? 'Retrying…' : 'Retry'}
                          </button>
                        )}
                        {job.status === 'failed' && job.errorMessage && (
                          <span className="text-red-400 text-xs truncate max-w-[180px]" title={job.errorMessage}>
                            {job.errorMessage}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
