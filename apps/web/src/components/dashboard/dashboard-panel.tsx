'use client';

import React, { useEffect, useState } from 'react';
import { renderApi, traceApi, healthApi, attributionApi, type ServerRenderJob, type JobTrace, type ServerMetrics, type AssetSearchSummary, type AttributionSummary } from '@/lib/api';
import { useStudioStore } from '@/stores/studio-store';


// ── Helpers ───────────────────────────────────────────────────

function statusBadge(status: ServerRenderJob['status'] | string) {
  const map: Record<string, string> = {
    completed: 'bg-green-700 text-green-100',
    failed: 'bg-red-800 text-red-100',
    running: 'bg-blue-700 text-blue-100',
    queued: 'bg-yellow-700 text-yellow-100',
    cancelled: 'bg-gray-600 text-gray-200',
    idle: 'bg-gray-600 text-gray-200',
    started: 'bg-blue-700 text-blue-100',
  };
  return map[status] ?? 'bg-gray-600 text-gray-200';
}

function relativeTime(ts: number): string {
  const diff = Math.floor((Date.now() - ts) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

// ── Sub-components ────────────────────────────────────────────

function StatCard({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-lg border border-[#2a2a4a] bg-[#16213e] p-4 flex flex-col gap-1">
      <span className="text-xs text-[#8888aa] uppercase tracking-wide">{label}</span>
      <span className="text-2xl font-bold text-[#eaeaea]">{value}</span>
      {sub && <span className="text-xs text-[#8888aa]">{sub}</span>}
    </div>
  );
}

// ── Render trend chart (client-side bucketing) ──────────────

type TrendWindow = 1 | 24 | 168;

interface TrendBucket {
  label: string;
  total: number;
  completed: number;
  failed: number;
}

function buildTrendBuckets(jobs: ServerRenderJob[], windowHours: TrendWindow): TrendBucket[] {
  const now = Date.now();
  const bucketCount = windowHours === 1 ? 6 : windowHours === 24 ? 8 : 7;
  const bucketMs = (windowHours * 3600_000) / bucketCount;

  const buckets: TrendBucket[] = Array.from({ length: bucketCount }, (_, i) => {
    const slotStart = now - (bucketCount - i) * bucketMs;
    const slotEnd   = slotStart + bucketMs;

    let label: string;
    if (windowHours === 1) {
      const minsAgo = Math.round(((bucketCount - i) * (60 / bucketCount)));
      label = `-${minsAgo}m`;
    } else if (windowHours === 24) {
      const hoursAgo = Math.round(((bucketCount - i) * (24 / bucketCount)));
      label = `-${hoursAgo}h`;
    } else {
      const daysAgo = bucketCount - i;
      label = `-${daysAgo}d`;
    }

    const slice = jobs.filter(
      (j) => j.createdAt >= slotStart && j.createdAt < slotEnd,
    );
    return {
      label,
      total: slice.length,
      completed: slice.filter((j) => j.status === 'completed').length,
      failed:    slice.filter((j) => j.status === 'failed').length,
    };
  });
  return buckets;
}

function RenderTrendChart({ jobs }: { jobs: ServerRenderJob[] }) {
  const [window, setWindow] = React.useState<TrendWindow>(24);
  const buckets = buildTrendBuckets(jobs, window);
  const maxTotal = Math.max(1, ...buckets.map((b) => b.total));

  return (
    <div className="rounded-lg border border-[#2a2a4a] bg-[#16213e] p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[#8888aa]">
          Render Success Trend
        </h3>
        <div className="flex rounded border border-[#2a2a4a] overflow-hidden">
          {([1, 24, 168] as TrendWindow[]).map((w) => (
            <button
              key={w}
              onClick={() => setWindow(w)}
              className={`px-2 py-0.5 text-[10px] transition-colors ${
                window === w
                  ? 'bg-[#e94560] text-white'
                  : 'text-[#8888aa] hover:text-[#eaeaea] bg-[#10162a]'
              }`}
            >
              {w === 1 ? '1h' : w === 24 ? '24h' : '7d'}
            </button>
          ))}
        </div>
      </div>

      {jobs.length === 0 ? (
        <p className="text-xs text-[#8888aa]">No render jobs yet.</p>
      ) : (
        <div className="space-y-2">
          {/* Bar chart */}
          <div className="flex items-end gap-1 h-20">
            {buckets.map((b) => {
              const completedPx = maxTotal > 0 ? (b.completed / maxTotal) * 80 : 0;
              const failedPx    = maxTotal > 0 ? (b.failed    / maxTotal) * 80 : 0;
              return (
                <div key={b.label} className="flex-1 flex flex-col items-center gap-px">
                  <div
                    className="w-full rounded-t bg-[#e94560] min-h-[1px]"
                    style={{ height: completedPx }}
                    title={`Completed: ${b.completed}`}
                  />
                  <div
                    className="w-full bg-red-900 min-h-[1px]"
                    style={{ height: failedPx }}
                    title={`Failed: ${b.failed}`}
                  />
                </div>
              );
            })}
          </div>
          {/* X-axis labels */}
          <div className="flex gap-1">
            {buckets.map((b) => (
              <span key={b.label} className="flex-1 text-center text-[9px] text-[#8888aa] truncate">
                {b.label}
              </span>
            ))}
          </div>
          {/* Legend */}
          <div className="flex gap-3 text-[10px] text-[#8888aa]">
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-[#e94560] inline-block" /> Completed</span>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-red-900 inline-block" /> Failed</span>
          </div>
        </div>
      )}
    </div>
  );
}

const EVENT_COLORS: Record<string, string> = {
  template_applied: 'bg-blue-500',
  iteration_applied: 'bg-green-500',
  render_completed: 'bg-purple-500',
};
const EVENT_LABELS: Record<string, string> = {
  template_applied: '\u6a21\u677f\u5e94\u7528',
  iteration_applied: '\u8fed\u4ee3\u521b\u4f5c',
  render_completed: '\u6e32\u67d3\u5b8c\u6210',
};
const DIMENSION_LABELS: Record<string, string> = {
  hookType: 'Hook \u624b\u6cd5',
  style: '\u89c6\u89c9\u98ce\u683c',
  feedbackType: '\u53cd\u9988\u7c7b\u578b',
  sentiment: '\u60c5\u7eea\u5012\u5411',
  category: '\u5546\u54c1\u7c7b\u76ee',
};

function AttributionChart({ summary }: { summary: AttributionSummary | null }) {
  const [activeDim, setActiveDim] = React.useState<string | null>(null);

  if (!summary) {
    return (
      <div className="rounded-lg border border-[#2a2a4a] bg-[#16213e] p-4">
        <p className="text-xs text-[#8888aa]">Loading attribution data\u2026</p>
      </div>
    );
  }

  if (summary.totalEvents === 0) {
    return (
      <div className="rounded-lg border border-[#2a2a4a] bg-[#16213e] p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[#8888aa] mb-2">
          \ud83d\udcca \u591a\u56e0\u5b50\u5f52\u56e0
        </h3>
        <p className="text-xs text-[#8888aa]">
          \u5c1a\u65e0\u5f52\u56e0\u6570\u636e\u3002\u70b9\u51fb\u2018\u7528\u6b64\u6a21\u677f\u751f\u6210\u2019\u6216\u5b8c\u6210\u53cd\u9988\u8fed\u4ee3\u540e\u81ea\u52a8\u8bb0\u5f55\u3002
        </p>
      </div>
    );
  }

  const priorityOrder = ['hookType', 'style', 'feedbackType', 'sentiment', 'category'];
  const sorted = [...summary.dimensions].sort((a, b) => {
    const ai = priorityOrder.indexOf(a.key);
    const bi = priorityOrder.indexOf(b.key);
    if (ai !== -1 && bi !== -1) return ai - bi;
    if (ai !== -1) return -1;
    if (bi !== -1) return 1;
    return b.values.reduce((s, v) => s + v.total, 0) - a.values.reduce((s, v) => s + v.total, 0);
  });

  const allEventTypes = Array.from(
    new Set(summary.dimensions.flatMap((d) => d.values.flatMap((v) => Object.keys(v.byEvent)))),
  );

  return (
    <div className="rounded-lg border border-[#2a2a4a] bg-[#16213e] p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[#8888aa]">
          \ud83d\udcca \u591a\u56e0\u5b50\u5f52\u56e0
        </h3>
        <span className="text-[10px] text-[#8888aa]">
          {summary.totalEvents} \u4e8b\u4ef6 / {summary.windowDays}d
        </span>
      </div>

      <div className="flex flex-wrap gap-2 mb-3">
        {allEventTypes.map((et) => (
          <span key={et} className="flex items-center gap-1 text-[10px] text-[#8888aa]">
            <span className={`w-2 h-2 rounded-sm inline-block ${EVENT_COLORS[et] ?? 'bg-gray-500'}`} />
            {EVENT_LABELS[et] ?? et}
          </span>
        ))}
      </div>

      <div className="flex flex-wrap gap-1 mb-3">
        {sorted.map((dim) => (
          <button
            key={dim.key}
            onClick={() => setActiveDim(activeDim === dim.key ? null : dim.key)}
            className={`px-2 py-0.5 text-[10px] rounded transition-colors ${
              activeDim === dim.key
                ? 'bg-[#e94560] text-white'
                : 'bg-[#2a2a4a] text-[#8888aa] hover:text-[#eaeaea]'
            }`}
          >
            {DIMENSION_LABELS[dim.key] ?? dim.key}
            <span className="ml-1 opacity-70">{dim.values.reduce((s, v) => s + v.total, 0)}</span>
          </button>
        ))}
      </div>

      {(() => {
        const dim = activeDim ? sorted.find((d) => d.key === activeDim) : sorted[0];
        if (!dim) return null;
        const maxTotal = Math.max(1, ...dim.values.map((v) => v.total));
        return (
          <div className="space-y-2">
            {dim.values.slice(0, 8).map((v) => (
              <div key={v.value} className="flex items-center gap-2">
                <span className="w-28 text-[10px] text-[#8888aa] truncate shrink-0" title={v.value}>
                  {v.value}
                </span>
                <div className="flex-1 h-3 rounded bg-[#2a2a4a] overflow-hidden flex">
                  {allEventTypes.map((et) => {
                    const count = v.byEvent[et] ?? 0;
                    const pct = (count / maxTotal) * 100;
                    return pct > 0 ? (
                      <div
                        key={et}
                        className={`h-full ${EVENT_COLORS[et] ?? 'bg-gray-500'} opacity-80`}
                        style={{ width: `${pct}%` }}
                        title={`${EVENT_LABELS[et] ?? et}: ${count}`}
                      />
                    ) : null;
                  })}
                </div>
                <span className="text-[10px] text-[#eaeaea] w-5 shrink-0 text-right">{v.total}</span>
              </div>
            ))}
          </div>
        );
      })()}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────

export const DashboardPanel: React.FC = () => {
  const { assets, generatedSceneAssets } = useStudioStore();
  const [jobs, setJobs] = useState<ServerRenderJob[]>([]);
  const [traces, setTraces] = useState<JobTrace[]>([]);
  const [serverMetrics, setServerMetrics] = useState<ServerMetrics | null>(null);
  const [searchSummary, setSearchSummary] = useState<AssetSearchSummary | null>(null);
  const [attributionSummary, setAttributionSummary] = useState<AttributionSummary | null>(null);
  const [searchWindowHours, setSearchWindowHours] = useState<1 | 24 | 168>(24);
  const [searchTopN, setSearchTopN] = useState<5 | 10 | 20>(5);
  const [loading, setLoading] = useState(true);
  const [searchSummaryRefreshing, setSearchSummaryRefreshing] = useState(false);

  useEffect(() => {
    let alive = true;
    const fetchDashboardData = async () => {
      setSearchSummaryRefreshing(true);
      const [fetchedJobs, fetchedTraces, fetchedMetrics] = await Promise.all([
        renderApi.listJobs(20),
        traceApi.getRecent(),
        healthApi.metrics(),
      ]);
      const [fetchedSearchSummary, fetchedAttribution] = await Promise.all([
        traceApi.getSearchSummary(searchWindowHours, searchTopN),
        attributionApi.getSummary(30).catch(() => null),
      ]);
      if (!alive) return;
      setJobs(fetchedJobs);
      setTraces(fetchedTraces);
      setServerMetrics(fetchedMetrics);
      setSearchSummary(fetchedSearchSummary);
      setAttributionSummary(fetchedAttribution);
      setLoading(false);
      setSearchSummaryRefreshing(false);
    };

    fetchDashboardData().catch(() => {
      if (alive) {
        setLoading(false);
        setSearchSummaryRefreshing(false);
      }
    });
    const timer = setInterval(() => {
      fetchDashboardData().catch(() => {
        // Keep stale data if refresh fails.
      });
    }, 10_000);

    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [searchWindowHours, searchTopN]);

  const totalJobs = jobs.length;
  const successJobs = jobs.filter((j) => j.status === 'completed').length;
  const failedJobs = jobs.filter((j) => j.status === 'failed').length;

  const imageAssets = assets.filter((a) => a.category === 'image').length;
  const videoAssets = assets.filter((a) => a.category === 'video').length;
  const audioAssets = assets.filter((a) => a.category === 'audio').length;

  const genImages = generatedSceneAssets.filter((a) => a.type === 'image').length;
  const genVideos = generatedSceneAssets.filter((a) => a.type === 'video').length;

  const counters = serverMetrics?.counters ?? {};
  const searchRequests = counters['asset_search_requests_total'] ?? 0;
  const searchHybrid = counters['asset_search_hybrid_requests'] ?? 0;
  const searchKeyword = counters['asset_search_keyword_requests'] ?? 0;
  const searchCandidatesTotal = counters['asset_search_candidates_total'] ?? 0;
  const searchMatchesTotal = counters['asset_search_matches_total'] ?? 0;
  const searchReturnedTotal = counters['asset_search_returned_total'] ?? 0;

  const fullRenderQueued = counters['render_jobs_queued'] ?? 0;
  const fullRenderCompleted = counters['render_jobs_completed'] ?? 0;
  const fullRenderFailed = counters['render_jobs_failed'] ?? 0;
  const partialRenderQueued = counters['partial_render_jobs_queued'] ?? 0;
  const partialRenderCompleted = counters['partial_render_jobs_completed'] ?? 0;
  const partialRenderFailed = counters['partial_render_jobs_failed'] ?? 0;

  const fullRenderTotal = fullRenderCompleted + fullRenderFailed;
  const partialRenderTotal = partialRenderCompleted + partialRenderFailed;
  const fullRenderSuccessRate = fullRenderTotal > 0
    ? Math.round((fullRenderCompleted / fullRenderTotal) * 100)
    : 0;
  const partialRenderSuccessRate = partialRenderTotal > 0
    ? Math.round((partialRenderCompleted / partialRenderTotal) * 100)
    : 0;

  const hitRate = searchCandidatesTotal > 0
    ? Math.round((searchMatchesTotal / searchCandidatesTotal) * 100)
    : 0;
  const avgReturned = searchRequests > 0
    ? (searchReturnedTotal / searchRequests).toFixed(1)
    : '0.0';
  const hybridPct = searchRequests > 0
    ? Math.round((searchHybrid / searchRequests) * 100)
    : 0;
  const keywordPct = searchRequests > 0
    ? Math.round((searchKeyword / searchRequests) * 100)
    : 0;

  return (
    <div className="flex flex-col gap-4 p-4 overflow-y-auto h-full text-[#eaeaea]">
      <h2 className="text-sm font-semibold uppercase tracking-widest text-[#8888aa]">
        📊 Dashboard
      </h2>

      {/* Stat cards row */}
      <div className="grid grid-cols-2 gap-3">
        <StatCard label="Total Renders" value={loading ? '…' : totalJobs} />
        <StatCard label="Successful" value={loading ? '…' : successJobs} sub={`${failedJobs} failed`} />
        <StatCard label="Uploaded Assets" value={assets.length} sub={`${imageAssets}img / ${videoAssets}vid / ${audioAssets}aud`} />
        <StatCard label="Generated Assets" value={generatedSceneAssets.length} sub={`${genImages}img / ${genVideos}vid`} />
      </div>

      {/* Render success trend chart */}
      <RenderTrendChart jobs={jobs} />

      {/* Mock conversion bar chart */}
      <AttributionChart summary={attributionSummary} />

      {/* Full vs Partial render observability */}
      <div className="rounded-lg border border-[#2a2a4a] bg-[#16213e] p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[#8888aa] mb-3">
          Render Mode Health
        </h3>
        {(fullRenderQueued + partialRenderQueued) === 0 ? (
          <p className="text-xs text-[#8888aa]">No render traffic yet.</p>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <StatCard
                label="Full Render"
                value={`${fullRenderSuccessRate}%`}
                sub={`${fullRenderCompleted} ok / ${fullRenderFailed} failed`}
              />
              <StatCard
                label="Partial Render"
                value={`${partialRenderSuccessRate}%`}
                sub={`${partialRenderCompleted} ok / ${partialRenderFailed} failed`}
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[10px] text-[#8888aa] mb-1">
                <span>Queued Jobs</span>
                <span>{fullRenderQueued} full / {partialRenderQueued} partial</span>
              </div>
              <div className="h-2 rounded bg-[#2a2a4a] overflow-hidden flex">
                <div
                  className="h-full bg-[#e94560]"
                  style={{
                    width: `${
                      fullRenderQueued + partialRenderQueued > 0
                        ? Math.round((fullRenderQueued / (fullRenderQueued + partialRenderQueued)) * 100)
                        : 0
                    }%`,
                  }}
                />
                <div
                  className="h-full bg-cyan-500"
                  style={{
                    width: `${
                      fullRenderQueued + partialRenderQueued > 0
                        ? Math.round((partialRenderQueued / (fullRenderQueued + partialRenderQueued)) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Asset search quality */}
      <div className="rounded-lg border border-[#2a2a4a] bg-[#16213e] p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[#8888aa] mb-3">
          Asset Search Quality
        </h3>
        {searchRequests === 0 ? (
          <p className="text-xs text-[#8888aa]">No search traffic yet. Use asset search to populate metrics.</p>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <StatCard label="Search Requests" value={searchRequests} />
              <StatCard label="Avg Returned" value={avgReturned} sub="assets / request" />
              <StatCard label="Hit Rate" value={`${hitRate}%`} sub={`${searchMatchesTotal}/${searchCandidatesTotal}`} />
              <StatCard label="Mode Mix" value={`${hybridPct}% Hybrid`} sub={`${keywordPct}% Keyword`} />
            </div>

            <div>
              <div className="flex items-center justify-between text-[10px] text-[#8888aa] mb-1">
                <span>Search Mode Distribution</span>
                <span>{searchHybrid} hybrid / {searchKeyword} keyword</span>
              </div>
              <div className="h-2 rounded bg-[#2a2a4a] overflow-hidden flex">
                <div className="h-full bg-[#e94560]" style={{ width: `${hybridPct}%` }} />
                <div className="h-full bg-blue-500" style={{ width: `${keywordPct}%` }} />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Search query analytics */}
      <div className="rounded-lg border border-[#2a2a4a] bg-[#16213e] p-4">
        <div className="flex items-center justify-between mb-3 gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[#8888aa]">
            Search Query Analytics
          </h3>
          <div className="flex items-center gap-1.5">
            {searchSummaryRefreshing && (
              <span className="text-[10px] text-[#8888aa]">Updating…</span>
            )}
            <div className="flex rounded border border-[#2a2a4a] overflow-hidden">
              {([
                { label: '1h', value: 1 as const },
                { label: '24h', value: 24 as const },
                { label: '7d', value: 168 as const },
              ]).map((option) => (
                <button
                  key={option.value}
                  onClick={() => setSearchWindowHours(option.value)}
                  className={`px-2 py-0.5 text-[10px] transition-colors ${
                    searchWindowHours === option.value
                      ? 'bg-[#e94560] text-white'
                      : 'text-[#8888aa] hover:text-[#eaeaea] bg-[#10162a]'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <div className="flex rounded border border-[#2a2a4a] overflow-hidden">
              {([
                { label: 'Top5', value: 5 as const },
                { label: 'Top10', value: 10 as const },
                { label: 'Top20', value: 20 as const },
              ]).map((option) => (
                <button
                  key={option.value}
                  onClick={() => setSearchTopN(option.value)}
                  className={`px-2 py-0.5 text-[10px] transition-colors ${
                    searchTopN === option.value
                      ? 'bg-blue-600 text-white'
                      : 'text-[#8888aa] hover:text-[#eaeaea] bg-[#10162a]'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        {!searchSummary || (searchSummary.totalSearchCompleted === 0 && searchSummary.totalSearchFailed === 0) ? (
          <p className="text-xs text-[#8888aa]">No asset search traces yet.</p>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <StatCard label="Completed" value={searchSummary.totalSearchCompleted} />
              <StatCard label="Failed" value={searchSummary.totalSearchFailed} />
            </div>

            <div>
              <h4 className="text-[10px] text-[#8888aa] mb-1">Top Queries</h4>
              {searchSummary.topQueries.length === 0 ? (
                <p className="text-xs text-[#8888aa]">No completed search queries in this window.</p>
              ) : (
                <div className="space-y-1.5">
                  {searchSummary.topQueries.map((item) => (
                    <div key={item.query} className="flex items-center gap-2 text-xs">
                      <span className="text-[#eaeaea] truncate flex-1">{item.query}</span>
                      <span className="text-[#8888aa] shrink-0">{item.count}x</span>
                      <span className="text-[#8888aa] shrink-0">avg {item.avgReturned.toFixed(1)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="text-[10px] text-[#8888aa] mb-1">Failure Reasons</h4>
              {searchSummary.failureReasons.length === 0 ? (
                <p className="text-xs text-[#8888aa]">No failures in this window.</p>
              ) : (
                <div className="space-y-1.5">
                  {searchSummary.failureReasons.map((item) => (
                    <div key={item.reason} className="flex items-center gap-2 text-xs">
                      <span className="text-red-300 truncate flex-1">{item.reason}</span>
                      <span className="text-[#8888aa] shrink-0">{item.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Recent render jobs */}
      <div className="rounded-lg border border-[#2a2a4a] bg-[#16213e] p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[#8888aa] mb-3">
          Recent Render Jobs
        </h3>
        {loading ? (
          <p className="text-xs text-[#8888aa]">Loading…</p>
        ) : jobs.length === 0 ? (
          <p className="text-xs text-[#8888aa]">No render jobs yet.</p>
        ) : (
          <div className="space-y-2">
            {jobs.slice(0, 8).map((job) => (
              <div
                key={job.id}
                className="flex items-center justify-between gap-2 text-xs"
              >
                <span className="font-mono text-[#8888aa] truncate w-24">{job.id.slice(0, 8)}…</span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${statusBadge(job.status)}`}
                >
                  {job.status}
                </span>
                <span className="text-[#8888aa] shrink-0">{relativeTime(job.createdAt)}</span>
                {job.publicUrl && (
                  <a
                    href={job.publicUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#e94560] hover:underline shrink-0"
                  >
                    ↓ Download
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent trace activity */}
      <div className="rounded-lg border border-[#2a2a4a] bg-[#16213e] p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[#8888aa] mb-3">
          Recent AI Activity
        </h3>
        {loading ? (
          <p className="text-xs text-[#8888aa]">Loading…</p>
        ) : traces.length === 0 ? (
          <p className="text-xs text-[#8888aa]">No trace data yet. Run a generation to see activity.</p>
        ) : (
          <div className="space-y-1.5">
            {traces.slice(0, 10).map((t) => (
              <div key={t.id} className="flex items-center gap-2 text-xs">
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${statusBadge(t.status)}`}
                >
                  {t.status}
                </span>
                <span className="text-[#eaeaea] truncate flex-1">{t.step}</span>
                {t.latencyMs != null && (
                  <span className="text-[#8888aa] shrink-0">{t.latencyMs}ms</span>
                )}
                <span className="text-[#8888aa] shrink-0">{relativeTime(t.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Multi-factor Attribution */}
      <div className="rounded-lg border border-[#2a2a4a] bg-[#16213e] p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[#8888aa] mb-3">
          Multi-Factor Attribution
        </h3>
        {jobs.length === 0 ? (
          <p className="text-xs text-[#8888aa]">No data yet.</p>
        ) : (
          <div className="space-y-2">
            {/* By resolution */}
            {(['1920x1080', '1280x720', '854x480'] as const).map((res) => {
              const subset = jobs.filter((j) => j.outputResolution === res);
              if (subset.length === 0) return null;
              const success = subset.filter((j) => j.status === 'completed').length;
              const pct = Math.round((success / subset.length) * 100);
              return (
                <div key={res} className="flex items-center gap-2 text-xs">
                  <span className="w-24 text-[#8888aa] shrink-0">{res}</span>
                  <div className="flex-1 h-1.5 rounded bg-[#2a2a4a] overflow-hidden">
                    <div className="h-full rounded bg-[#e94560]" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="text-[#eaeaea] w-14 text-right text-[10px]">
                    {success}/{subset.length} ({pct}%)
                  </span>
                </div>
              );
            })}
            {/* By format */}
            {(['mp4', 'webm'] as const).map((fmt) => {
              const subset = jobs.filter((j) => j.outputFormat === fmt);
              if (subset.length === 0) return null;
              const success = subset.filter((j) => j.status === 'completed').length;
              const pct = Math.round((success / subset.length) * 100);
              return (
                <div key={fmt} className="flex items-center gap-2 text-xs">
                  <span className="w-24 text-[#8888aa] shrink-0">{fmt.toUpperCase()}</span>
                  <div className="flex-1 h-1.5 rounded bg-[#2a2a4a] overflow-hidden">
                    <div className="h-full rounded bg-blue-500" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="text-[#eaeaea] w-14 text-right text-[10px]">
                    {success}/{subset.length} ({pct}%)
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Server Observability metrics */}
      {serverMetrics && (
        <div className="rounded-lg border border-[#2a2a4a] bg-[#16213e] p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[#8888aa] mb-3">
            Server Metrics
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <StatCard
              label="Uptime"
              value={`${Math.floor(serverMetrics.uptimeMs / 60000)}m`}
            />
            <StatCard
              label="Requests"
              value={serverMetrics.counters['requests_total'] ?? 0}
            />
            {Object.entries(serverMetrics.counters)
              .filter(([k]) => k !== 'requests_total')
              .map(([k, v]) => (
                <StatCard key={k} label={k.replace(/_/g, ' ')} value={v} />
              ))}
          </div>
        </div>
      )}
    </div>
  );
};
