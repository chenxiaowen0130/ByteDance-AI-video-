// ═══════════════════════════════════════════════════════════════
// SaaS types — billing, subscription, tenant, usage, feedback
// ═══════════════════════════════════════════════════════════════
//
// Previously: packages/types/src/saas-types.ts (merged v18b)

export type PlanSlug = 'free' | 'pro' | 'enterprise';

export interface PlanDefinition {
  id: string;
  name: string;
  slug: PlanSlug;
  priceMonthly: number;
  quotaProjects: number;
  quotaVideosPerMonth: number;
  quotaStorageMb: number;
  maxVideoDuration: number;
  maxResolution: '720p' | '1080p' | '4K';
  watermarkEnabled: boolean;
  features: string[];
  sortOrder: number;
}

export interface TenantInfo {
  id: string;
  name: string;
  slug: string;
  plan: PlanSlug;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  quotaProjects: number;
  quotaStorageMb: number;
  quotaVideosPerMonth: number;
  createdAt: number;
}

export type SubscriptionStatus = 'active' | 'past_due' | 'canceled' | 'incomplete' | 'trialing';

export interface SubscriptionInfo {
  id: string;
  tenantId: string;
  planId: string;
  stripeSubscriptionId?: string;
  status: SubscriptionStatus;
  currentPeriodStart?: number;
  currentPeriodEnd?: number;
  cancelAtPeriodEnd: boolean;
}

export type UsageMetric = 'video_generated' | 'script_generated' | 'api_call' | 'storage_used';

export interface QuotaCheck {
  allowed: boolean;
  current: number;
  limit: number;
  metric: string;
}

export interface UsageSummary {
  metric: UsageMetric;
  current: number;
  limit: number;
  percentUsed: number;
  period: string;
}

export interface CheckoutRequest { planId: string }
export interface CheckoutResponse { url: string }

export interface BillingInfo {
  tenant: { id: string; plan: string };
  plan: PlanDefinition | null;
  subscription: SubscriptionInfo | null;
  usage: UsageSummary[];
}

export type FeedbackCategory = 'quality' | 'relevance' | 'speed' | 'style' | 'voiceover';

export interface FeedbackEntry {
  id: string;
  scriptId: string;
  userId: string;
  rating: number;
  reason?: string;
  category?: FeedbackCategory;
  aiPromptUsed?: string;
  aiModelUsed?: string;
  createdAt: number;
}

export interface FeedbackStats {
  scriptId: string;
  avgRating: number;
  count: number;
}

export interface AdminDashboard {
  totalUsers: number;
  totalVideos: number;
  avgRating: number;
  totalFeedback: number;
  mrr: number;
  activeSubscriptions: number;
  recentFeedback: FeedbackEntry[];
}

export interface TeamMember {
  id: string;
  email: string;
  role: 'admin' | 'member';
  joinedAt: number;
}

export interface TeamInvitation {
  id: string;
  tenantId: string;
  email: string;
  role: 'admin' | 'member';
  invitedBy: string;
  status: 'pending' | 'accepted' | 'expired';
  expiresAt: number;
  createdAt: number;
}
