'use client';

import { Suspense, useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { billingApi } from '@/lib/api';

interface Plan {
  id: string;
  name: string;
  slug: string;
  priceMonthly: number;
  quotaVideosPerMonth: number;
  quotaProjects: number;
  maxResolution: string;
  watermarkEnabled: boolean;
  features: string[];
}

interface BillingInfo {
  tenant: { id: string; plan: string };
  plan: Plan | null;
  subscription: { status: string; currentPeriodEnd: number } | null;
  usage?: { videosThisMonth: number; quotaVideosPerMonth: number };
}

function BillingContent() {
  const searchParams = useSearchParams();
  const [billingInfo, setBillingInfo] = useState<BillingInfo | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'cancel'; message: string } | null>(() => {
    const success = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('success');
    const canceled = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('canceled');
    if (success === 'true') return { type: 'success', message: 'Payment successful! Your plan has been upgraded.' };
    if (canceled === 'true') return { type: 'cancel', message: 'Checkout canceled. No charges were made.' };
    return null;
  });

  useEffect(() => {
    if (searchParams.get('success') === 'true') {
      setBanner({ type: 'success', message: 'Payment successful! Your plan has been upgraded.' });
    } else if (searchParams.get('canceled') === 'true') {
      setBanner({ type: 'cancel', message: 'Checkout canceled. No charges were made.' });
    }
  }, [searchParams]);

  useEffect(() => {
    async function load() {
      try {
        const [billingData, plansData] = await Promise.all([
          billingApi.getCurrent().catch(() => null),
          billingApi.getPlans().catch(() => ({ plans: [] })),
        ]);
        if (billingData) setBillingInfo(billingData as BillingInfo);
        setPlans(plansData.plans);
      } catch { /* ignore */ }
      finally { setLoading(false); }
    }
    load();
  }, []);

  const handleUpgrade = async (planId: string) => {
    setActionLoading(planId);
    try {
      const { url } = await billingApi.createCheckout(planId);
      window.location.href = url;
    } catch { /* ignore */ }
    setActionLoading(null);
  };

  const handlePortal = async () => {
    setActionLoading('portal');
    try {
      const { url } = await billingApi.openPortal();
      window.location.href = url;
    } catch { /* ignore */ }
    setActionLoading(null);
  };

  if (loading) {
    return <div className="text-gray-400 animate-pulse">Loading billing info...</div>;
  }

  const currentPlan = billingInfo?.plan?.slug || 'free';

  return (
    <div className="space-y-6">
      {banner && (
        <div
          className={`p-4 rounded-xl border text-sm flex items-center justify-between ${
            banner.type === 'success'
              ? 'bg-green-900/30 border-green-700 text-green-300'
              : 'bg-yellow-900/30 border-yellow-700 text-yellow-300'
          }`}
        >
          <span>{banner.type === 'success' ? '✓ ' : '⚠ '}{banner.message}</span>
          <button onClick={() => setBanner(null)} className="opacity-60 hover:opacity-100 ml-4">×</button>
        </div>
      )}
      <div className="bg-gray-900 rounded-xl border border-gray-800 p-6">
        <h2 className="text-lg font-semibold text-white mb-2">Current Plan</h2>
        <div className="flex items-center gap-2">
          <span className="px-3 py-1 rounded-full text-sm font-medium bg-blue-900/40 text-blue-300 border border-blue-800">
            {billingInfo?.plan?.name || 'Free'}
          </span>
          {billingInfo?.subscription?.status === 'active' && (
            <span className="text-sm text-green-400">Active</span>
          )}
        </div>
        {billingInfo?.usage != null && (
          <div className="mt-4">
            <div className="flex justify-between text-xs text-gray-400 mb-1">
              <span>Videos this month</span>
              <span>
                {billingInfo.usage.videosThisMonth}
                {billingInfo.usage.quotaVideosPerMonth === -1
                  ? ' / Unlimited'
                  : ` / ${billingInfo.usage.quotaVideosPerMonth}`}
              </span>
            </div>
            {billingInfo.usage.quotaVideosPerMonth !== -1 && (
              <div className="w-full bg-gray-800 rounded-full h-2">
                <div
                  className="bg-blue-500 rounded-full h-2 transition-all"
                  style={{
                    width: `${Math.min(100, (billingInfo.usage.videosThisMonth / billingInfo.usage.quotaVideosPerMonth) * 100)}%`,
                  }}
                />
              </div>
            )}
          </div>
        )}
        {billingInfo?.subscription && (
          <div className="mt-3 text-sm text-gray-400">
            {billingInfo.subscription.status === 'active' && (
              <p>Your subscription renews on{' '}
                {new Date(billingInfo.subscription.currentPeriodEnd).toLocaleDateString()}
              </p>
            )}
          </div>
        )}
        {currentPlan !== 'free' && (
          <button
            onClick={handlePortal}
            disabled={actionLoading === 'portal'}
            className="mt-4 px-4 py-2 bg-gray-800 hover:bg-gray-700 text-gray-200 text-sm rounded-lg border border-gray-700 transition-colors"
          >
            Manage Billing Portal
          </button>
        )}
      </div>

      <h2 className="text-lg font-semibold text-white">Available Plans</h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {plans.map((plan) => {
          const isCurrent = currentPlan === plan.slug;
          return (
            <div
              key={plan.id}
              className={`bg-gray-900 rounded-xl border p-6 space-y-3 ${
                isCurrent ? 'border-blue-500 ring-1 ring-blue-500/30' : 'border-gray-800'
              }`}
            >
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-white">{plan.name}</h3>
                {isCurrent && (
                  <span className="px-2 py-0.5 rounded text-xs bg-blue-900/40 text-blue-300">Current</span>
                )}
              </div>
              <div>
                <span className="text-2xl font-bold text-white">
                  ${(plan.priceMonthly / 100).toFixed(0)}
                </span>
                <span className="text-gray-400 text-sm">/mo</span>
              </div>
              <ul className="space-y-1.5 text-sm text-gray-400">
                <li>{plan.quotaVideosPerMonth === -1 ? 'Unlimited' : plan.quotaVideosPerMonth} videos/mo</li>
                <li>{plan.quotaProjects} projects</li>
                <li>Up to {plan.maxResolution}</li>
                {plan.watermarkEnabled && <li className="text-yellow-500">Watermark included</li>}
                {!plan.watermarkEnabled && <li className="text-green-400">No watermark</li>}
                {plan.features.includes('api_access') && <li>API access</li>}
                {plan.features.includes('team_collaboration') && <li>Team collaboration</li>}
                {plan.features.includes('viral_analysis') && <li>Viral analysis</li>}
              </ul>
              {!isCurrent && plan.slug !== 'free' && (
                <button
                  onClick={() => handleUpgrade(plan.id)}
                  disabled={actionLoading === plan.id}
                  className="w-full py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 text-white text-sm rounded-lg transition-colors"
                >
                  {actionLoading === plan.id ? 'Redirecting...' : `Upgrade to ${plan.name}`}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function BillingPage() {
  return (
    <Suspense fallback={<div className="text-gray-400 animate-pulse">Loading billing info...</div>}>
      <BillingContent />
    </Suspense>
  );
}
