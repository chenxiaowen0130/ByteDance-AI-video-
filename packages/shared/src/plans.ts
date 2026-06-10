import type { PlanDefinition } from './saas-types';

/**
 * Pricing plan constants — single source of truth for plan definitions.
 * Used by both server (seed data) and web (pricing UI).
 */

export const FREE_PLAN: PlanDefinition = {
  id: 'plan_free',
  name: 'Free',
  slug: 'free',
  priceMonthly: 0,
  quotaProjects: 1,
  quotaVideosPerMonth: 3,
  quotaStorageMb: 100,
  maxVideoDuration: 60,
  maxResolution: '720p',
  watermarkEnabled: true,
  features: [
    'script_generation',
    'storyboard',
    'tts',
    'bgm',
    'compliance_basic',
  ],
  sortOrder: 1,
};

export const PRO_PLAN: PlanDefinition = {
  id: 'plan_pro',
  name: 'Pro',
  slug: 'pro',
  priceMonthly: 2900,
  quotaProjects: 5,
  quotaVideosPerMonth: 50,
  quotaStorageMb: 1024,
  maxVideoDuration: 120,
  maxResolution: '1080p',
  watermarkEnabled: false,
  features: [
    'script_generation',
    'storyboard',
    'tts',
    'bgm',
    'compliance_full',
    'viral_analysis',
    'cold_start',
    'priority_rendering',
    'custom_branding',
  ],
  sortOrder: 2,
};

export const ENTERPRISE_PLAN: PlanDefinition = {
  id: 'plan_enterprise',
  name: 'Enterprise',
  slug: 'enterprise',
  priceMonthly: 9900,
  quotaProjects: 50,
  quotaVideosPerMonth: -1,
  quotaStorageMb: 10240,
  maxVideoDuration: 300,
  maxResolution: '4K',
  watermarkEnabled: false,
  features: [
    'script_generation',
    'storyboard',
    'tts',
    'bgm',
    'compliance_full',
    'viral_analysis',
    'cold_start',
    'priority_rendering',
    'custom_branding',
    'api_access',
    'team_collaboration',
    'analytics',
    'dedicated_support',
    'custom_templates',
  ],
  sortOrder: 3,
};

export const ALL_PLANS: PlanDefinition[] = [FREE_PLAN, PRO_PLAN, ENTERPRISE_PLAN];

export function getPlanBySlug(slug: string): PlanDefinition | undefined {
  return ALL_PLANS.find((p) => p.slug === slug);
}

export function getPlanById(id: string): PlanDefinition | undefined {
  return ALL_PLANS.find((p) => p.id === id);
}
