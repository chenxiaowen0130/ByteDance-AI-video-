import { db } from './client';
import { plans } from './schema';

export async function seedPlans(): Promise<void> {
  const existing = await db.select().from(plans);
  if (existing.length > 0) return;

  const now = Date.now();

  await db.insert(plans).values([
    {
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
      features: JSON.stringify(['script_generation', 'storyboard', 'tts', 'bgm', 'compliance_basic']),
      sortOrder: 1,
      isActive: true,
      createdAt: now,
    },
    {
      id: 'plan_pro',
      name: 'Pro',
      slug: 'pro',
      priceMonthly: 2900, // $29.00
      quotaProjects: 5,
      quotaVideosPerMonth: 50,
      quotaStorageMb: 1024,
      maxVideoDuration: 120,
      maxResolution: '1080p',
      watermarkEnabled: false,
      features: JSON.stringify([
        'script_generation', 'storyboard', 'tts', 'bgm',
        'compliance_full', 'viral_analysis', 'cold_start',
        'priority_rendering', 'custom_branding',
      ]),
      sortOrder: 2,
      isActive: true,
      createdAt: now,
    },
    {
      id: 'plan_enterprise',
      name: 'Enterprise',
      slug: 'enterprise',
      priceMonthly: 9900, // $99.00
      quotaProjects: 50,
      quotaVideosPerMonth: -1, // unlimited
      quotaStorageMb: 10240,
      maxVideoDuration: 300,
      maxResolution: '4K',
      watermarkEnabled: false,
      features: JSON.stringify([
        'script_generation', 'storyboard', 'tts', 'bgm',
        'compliance_full', 'viral_analysis', 'cold_start',
        'priority_rendering', 'custom_branding',
        'api_access', 'team_collaboration', 'analytics',
        'dedicated_support', 'custom_templates',
      ]),
      sortOrder: 3,
      isActive: true,
      createdAt: now,
    },
  ]);
}
