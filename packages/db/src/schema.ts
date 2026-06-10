import { sql } from 'drizzle-orm';
import { pgTable, text, integer, bigint, boolean, real, index } from 'drizzle-orm/pg-core';
import { pgVector } from './pg-vector';

// ── Auth: Users & API Keys ──────────────────────────────────

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  tenantId: text('tenant_id'),
  role: text('role', { enum: ['admin', 'member'] }).notNull().default('member'),
  onboardingCompleted: boolean('onboarding_completed').notNull().default(false),
  avatarUrl: text('avatar_url'),
  createdAt: bigint('created_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
  deletedAt: bigint('deleted_at', { mode: 'number' }),
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

export const apiKeys = pgTable('api_keys', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  keyHash: text('key_hash').notNull(), // SHA-256 of plaintext key
  prefix: text('prefix').notNull(),     // First 8 chars for display in UI
  scopes: text('scopes').notNull().default('["*"]'),
  lastUsedAt: bigint('last_used_at', { mode: 'number' }),
  expiresAt: bigint('expires_at', { mode: 'number' }),
  revokedAt: bigint('revoked_at', { mode: 'number' }),
  createdAt: bigint('created_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
},
(table) => ({
  userIdIdx: index('idx_api_keys_user_id').on(table.userId),
  keyHashIdx: index('idx_api_keys_key_hash').on(table.keyHash),
}));

export type ApiKey = typeof apiKeys.$inferSelect;
export type NewApiKey = typeof apiKeys.$inferInsert;

// ── Projects ─────────────────────────────────────────────────

export const projects = pgTable('projects', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id'),
  name: text('name').notNull(),
  productTitle: text('product_title').notNull().default(''),
  productUrl: text('product_url').notNull().default(''),
  productCategory: text('product_category').notNull().default('generic'),
  createdAt: bigint('created_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
  deletedAt: bigint('deleted_at', { mode: 'number' }),
  createdBy: text('created_by'),
  updatedBy: text('updated_by'),
});

export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;

// ── Assets ───────────────────────────────────────────────────

export const assets = pgTable('assets', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id'),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  fileName: text('file_name').notNull(),
  mimeType: text('mime_type').notNull(),
  filePath: text('file_path').notNull(),
  publicUrl: text('public_url').notNull(),
  fileSize: integer('file_size').notNull().default(0),
  metadata: text('metadata').notNull().default('{}'),
  embedding: text('embedding'), // kept as text for backward compat; use vectorEmbeddings for pgvector queries
  createdAt: bigint('created_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
  deletedAt: bigint('deleted_at', { mode: 'number' }),
  createdBy: text('created_by'),
},
(table) => ({
  projectIdx:      index('idx_assets_project_id').on(table.projectId),
  projectAliveIdx: index('idx_assets_project_alive').on(table.projectId, table.deletedAt),
}));

export type Asset = typeof assets.$inferSelect;
export type NewAsset = typeof assets.$inferInsert;

// ── Scripts ──────────────────────────────────────────────────

export const scripts = pgTable('scripts', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id'),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  prompt: text('prompt').notNull(),
  productTitle: text('product_title').notNull().default(''),
  productCategory: text('product_category').notNull().default('generic'),
  tone: text('tone').notNull().default('professional'),
  targetAudience: text('target_audience').notNull().default('general'),
  durationTarget: integer('duration_target').notNull().default(15),
  stylePreset: text('style_preset').notNull().default('commercial'),
  scriptJson: text('script_json'),
  storyboardJson: text('storyboard_json'),
  compositionsJson: text('compositions_json'),
  status: text('status', { enum: ['pending', 'generating', 'completed', 'failed'] }).notNull().default('pending'),
  errorMessage: text('error_message'),
  createdAt: bigint('created_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
  deletedAt: bigint('deleted_at', { mode: 'number' }),
  createdBy: text('created_by'),
  updatedBy: text('updated_by'),
},
(table) => ({
  projectIdx: index('idx_scripts_project_id').on(table.projectId),
  statusIdx:  index('idx_scripts_project_status_created').on(table.projectId, table.status, table.createdAt),
}));

export type Script = typeof scripts.$inferSelect;
export type NewScript = typeof scripts.$inferInsert;
// ── Viral Templates (爆款 DNA 库) ──────────────────────────────

export const viralTemplates = pgTable('viral_templates', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  category: text('category').notNull().default('generic'),
  sourceDescription: text('source_description').notNull(),
  sourceUrl: text('source_url'),
  hookType: text('hook_type').notNull().default(''),
  sellingPoints: text('selling_points').notNull().default('[]'),
  cameraMotions: text('camera_motions').notNull().default('[]'),
  style: text('style').notNull().default(''),
  narrationPattern: text('narration_pattern').notNull().default(''),
  sceneBreakdown: text('scene_breakdown').notNull().default('[]'),
  estimatedDuration: integer('estimated_duration').notNull().default(15),
  createdAt: bigint('created_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
  deletedAt: bigint('deleted_at', { mode: 'number' }),
  createdBy: text('created_by'),
});

export type ViralTemplate = typeof viralTemplates.$inferSelect;
export type NewViralTemplate = typeof viralTemplates.$inferInsert;
// ── Render Jobs ──────────────────────────────────────────────

export const renderJobs = pgTable('render_jobs', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id'),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  scriptId: text('script_id').references(() => scripts.id, { onDelete: 'set null' }),
  compositionJson: text('composition_json').notNull(),
  outputFormat: text('output_format').notNull().default('mp4'),
  outputResolution: text('output_resolution').notNull().default('1920x1080'),
  outputPath: text('output_path'),
  publicUrl: text('public_url'),
  status: text('status', { enum: ['queued', 'running', 'completed', 'failed', 'cancelled'] }).notNull().default('queued'),
  progress: real('progress').notNull().default(0),
  currentFrame: integer('current_frame').notNull().default(0),
  totalFrames: integer('total_frames').notNull().default(0),
  errorMessage: text('error_message'),
  retryCount: integer('retry_count').notNull().default(0),
  createdAt: bigint('created_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
  startedAt: bigint('started_at', { mode: 'number' }),
  completedAt: bigint('completed_at', { mode: 'number' }),
  deletedAt: bigint('deleted_at', { mode: 'number' }),
  createdBy: text('created_by'),
},
(table) => ({
  projectIdx: index('idx_render_jobs_project_id').on(table.projectId),
  scriptIdx:  index('idx_render_jobs_script_id').on(table.scriptId),
  statusIdx:  index('idx_render_jobs_status_created').on(table.status, table.createdAt),
}));

export type RenderJob = typeof renderJobs.$inferSelect;
export type NewRenderJob = typeof renderJobs.$inferInsert;

// ── Generated Assets (from Volcengine) ───────────────────────

export const generatedAssets = pgTable('generated_assets', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id'),
  scriptId: text('script_id').notNull().references(() => scripts.id, { onDelete: 'cascade' }),
  sceneIndex: integer('scene_index').notNull(),
  type: text('type', { enum: ['image', 'video', 'audio'] }).notNull(),
  volcengineJobId: text('volcengine_job_id'),
  localPath: text('local_path'),
  publicUrl: text('public_url'),
  generationPrompt: text('generation_prompt').notNull().default(''),
  status: text('status', { enum: ['pending', 'generating', 'completed', 'failed'] }).notNull().default('pending'),
  errorMessage: text('error_message'),
  createdAt: bigint('created_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
  completedAt: bigint('completed_at', { mode: 'number' }),
  deletedAt: bigint('deleted_at', { mode: 'number' }),
  createdBy: text('created_by'),
},
(table) => ({
  scriptIdx: index('idx_generated_assets_script_id').on(table.scriptId),
}));

export type GeneratedAsset = typeof generatedAssets.$inferSelect;
export type NewGeneratedAsset = typeof generatedAssets.$inferInsert;

// ── Job Traces (observability) ────────────────────────────────

export const jobTraces = pgTable('job_traces', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id'),
  jobId: text('job_id').notNull(),
  step: text('step').notNull(),
  status: text('status', { enum: ['started', 'completed', 'failed'] }).notNull(),
  inputJson: text('input_json'),
  outputJson: text('output_json'),
  errorMessage: text('error_message'),
  latencyMs: integer('latency_ms'),
  createdAt: bigint('created_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
},
(table) => ({
  jobIdx: index('idx_job_traces_job_id').on(table.jobId),
}));

export type JobTrace = typeof jobTraces.$inferSelect;
export type NewJobTrace = typeof jobTraces.$inferInsert;

// ── Attribution Events (多因子归因) ─────────────────────────────

export const attributionEvents = pgTable('attribution_events', {
  id: text('id').primaryKey(),
  // 'template_applied' | 'iteration_applied' | 'render_completed'
  eventType: text('event_type').notNull(),
  // JSON: { hookType?, style?, narrationPattern?, feedbackType?, sentiment?,
  //         sellingPointCount?, category?, painPointCount?, wishCount? }
  factors: text('factors').notNull().default('{}'),
  createdAt: bigint('created_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
},
(table) => ({
  eventTypeIdx: index('idx_attribution_events_type').on(table.eventType),
}));

export type AttributionEvent = typeof attributionEvents.$inferSelect;
export type NewAttributionEvent = typeof attributionEvents.$inferInsert;

// ── Cold-Start Bundles (导流冷启动加速) ──────────────────────────

export const coldStartBundles = pgTable('cold_start_bundles', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  projectId: text('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  campaignGoal: text('campaign_goal').notNull().default(''),
  productTitle: text('product_title').notNull().default(''),
  productCategory: text('product_category').notNull().default('generic'),
  targetAudience: text('target_audience').notNull().default('general'),
  bundleSize: integer('bundle_size').notNull().default(3),
  // JSON: Array<{ scriptId, hookType, style, tone, promptFocus }>
  variantsJson: text('variants_json').notNull().default('[]'),
  status: text('status', { enum: ['generating', 'ready', 'partial'] }).notNull().default('generating'),
  createdAt: bigint('created_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
},
(table) => ({
  projectIdx: index('idx_cold_start_bundles_project_id').on(table.projectId),
}));

export type ColdStartBundle = typeof coldStartBundles.$inferSelect;
export type NewColdStartBundle = typeof coldStartBundles.$inferInsert;

// ── Compliance Reviews (合规审核) ─────────────────────────────

export const complianceReviews = pgTable('compliance_reviews', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  scriptId: text('script_id').notNull().references(() => scripts.id, { onDelete: 'cascade' }),
  // 'checking' | 'passed' | 'flagged' | 'blocked'
  status: text('status', { enum: ['checking', 'passed', 'flagged', 'blocked'] }).notNull().default('checking'),
  // JSON: ComplianceIssue[]
  issuesJson: text('issues_json').notNull().default('[]'),
  checkedAt: bigint('checked_at', { mode: 'number' }),
  createdAt: bigint('created_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
},
(table) => ({
  scriptIdx: index('idx_compliance_reviews_script_id').on(table.scriptId),
}));

export type ComplianceReview = typeof complianceReviews.$inferSelect;
export type NewComplianceReview = typeof complianceReviews.$inferInsert;

// ── TTS Jobs (配音合成) ─────────────────────────────────

export const ttsJobs = pgTable('tts_jobs', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  scriptId: text('script_id').notNull().references(() => scripts.id, { onDelete: 'cascade' }),
  voiceType: text('voice_type').notNull().default('zh_female_shuangkuaisisi'),
  speedRatio: real('speed_ratio').notNull().default(1.0),
  // JSON: Array<{ index, text, audioPath, audioUrl, durationMs, status }>
  scenesJson: text('scenes_json').notNull().default('[]'),
  srtContent: text('srt_content').notNull().default(''),
  status: text('status', { enum: ['pending', 'synthesizing', 'completed', 'failed'] }).notNull().default('pending'),
  errorMessage: text('error_message'),
  createdAt: bigint('created_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
  completedAt: bigint('completed_at', { mode: 'number' }),
},
(table) => ({
  scriptIdx:       index('idx_tts_jobs_script_id').on(table.scriptId),
  scriptStatusIdx: index('idx_tts_jobs_script_status').on(table.scriptId, table.status),
}));

export type TtsJob = typeof ttsJobs.$inferSelect;
export type NewTtsJob = typeof ttsJobs.$inferInsert;

// ── BGM Assignments (配乐指派) ────────────────────────────

export const bgmAssignments = pgTable('bgm_assignments', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  scriptId: text('script_id').notNull().references(() => scripts.id, { onDelete: 'cascade' }).unique(),
  trackId: text('track_id').notNull(),
  volume: real('volume').notNull().default(0.35),
  fadeIn: integer('fade_in').notNull().default(2),   // seconds
  fadeOut: integer('fade_out').notNull().default(3),  // seconds
  createdAt: bigint('created_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
},
(table) => ({
  scriptIdx: index('idx_bgm_assignments_script_id').on(table.scriptId),
}));

export type BgmAssignment = typeof bgmAssignments.$inferSelect;
export type NewBgmAssignment = typeof bgmAssignments.$inferInsert;

// ── Clip Plans (智能剪辑计划) ────────────────────────────

export const clipPlans = pgTable('clip_plans', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  scriptId: text('script_id').notNull().references(() => scripts.id, { onDelete: 'cascade' }).unique(),
  // JSON: ClipPlan type
  planJson: text('plan_json').notNull().default('{}'),
  status: text('status', { enum: ['assembling', 'completed', 'failed'] }).notNull().default('assembling'),
  errorMessage: text('error_message'),
  createdAt: bigint('created_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
},
(table) => ({
  scriptIdx: index('idx_clip_plans_script_id').on(table.scriptId),
}));

export type ClipPlan = typeof clipPlans.$inferSelect;
export type NewClipPlan = typeof clipPlans.$inferInsert;

// ═══════════════════════════════════════════════════════════════
// SaaS: Tenants, Plans, Subscriptions, Usage, Feedback
// ═══════════════════════════════════════════════════════════════

export const tenants = pgTable('tenants', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  plan: text('plan').notNull().default('free'),
  stripeCustomerId: text('stripe_customer_id'),
  stripeSubscriptionId: text('stripe_subscription_id'),
  quotaProjects: integer('quota_projects').notNull().default(1),
  quotaStorageMb: integer('quota_storage_mb').notNull().default(100),
  quotaVideosPerMonth: integer('quota_videos_per_month').notNull().default(3),
  createdAt: bigint('created_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
});

export type Tenant = typeof tenants.$inferSelect;
export type NewTenant = typeof tenants.$inferInsert;

export const plans = pgTable('plans', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(), // free, pro, enterprise
  priceMonthly: integer('price_monthly').notNull().default(0), // cents
  quotaProjects: integer('quota_projects').notNull().default(1),
  quotaVideosPerMonth: integer('quota_videos_per_month').notNull().default(3),
  quotaStorageMb: integer('quota_storage_mb').notNull().default(100),
  maxVideoDuration: integer('max_video_duration').notNull().default(60), // seconds
  maxResolution: text('max_resolution').notNull().default('720p'),
  watermarkEnabled: boolean('watermark_enabled').notNull().default(true),
  features: text('features').notNull().default('[]'), // JSON string[]
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: bigint('created_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
});

export type Plan = typeof plans.$inferSelect;
export type NewPlan = typeof plans.$inferInsert;

export const subscriptions = pgTable('subscriptions', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  planId: text('plan_id').notNull().references(() => plans.id),
  stripeSubscriptionId: text('stripe_subscription_id'),
  status: text('status', { enum: ['active', 'past_due', 'canceled', 'incomplete', 'trialing'] })
    .notNull().default('active'),
  currentPeriodStart: bigint('current_period_start', { mode: 'number' }),
  currentPeriodEnd: bigint('current_period_end', { mode: 'number' }),
  cancelAtPeriodEnd: boolean('cancel_at_period_end').notNull().default(false),
  createdAt: bigint('created_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
  updatedAt: bigint('updated_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
},
(table) => ({
  tenantIdx: index('idx_subscriptions_tenant_id').on(table.tenantId),
}));

export type Subscription = typeof subscriptions.$inferSelect;
export type NewSubscription = typeof subscriptions.$inferInsert;

export const usageRecords = pgTable('usage_records', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  metric: text('metric').notNull(), // 'video_generated', 'api_call', 'storage_used', 'script_generated'
  amount: integer('amount').notNull().default(1),
  metadata: text('metadata').notNull().default('{}'), // JSON: { projectId, scriptId, ... }
  period: text('period').notNull(), // '2026-06' (YYYY-MM)
  createdAt: bigint('created_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
},
(table) => ({
  tenantPeriodIdx: index('idx_usage_tenant_period').on(table.tenantId, table.period),
  metricIdx: index('idx_usage_metric').on(table.metric),
}));

export type UsageRecord = typeof usageRecords.$inferSelect;
export type NewUsageRecord = typeof usageRecords.$inferInsert;

export const feedbacks = pgTable('feedbacks', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull(),
  scriptId: text('script_id').notNull().references(() => scripts.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  rating: integer('rating').notNull(), // 1-5
  reason: text('reason'), // optional text feedback
  category: text('category'), // 'quality', 'relevance', 'speed', 'style', 'voiceover'
  aiPromptUsed: text('ai_prompt_used'), // prompt version for tracking
  aiModelUsed: text('ai_model_used'),
  createdAt: bigint('created_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
},
(table) => ({
  scriptIdx: index('idx_feedbacks_script_id').on(table.scriptId),
  userIdx: index('idx_feedbacks_user_id').on(table.userId),
}));

export type Feedback = typeof feedbacks.$inferSelect;
export type NewFeedback = typeof feedbacks.$inferInsert;

export const teamInvitations = pgTable('team_invitations', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),
  email: text('email').notNull(),
  role: text('role', { enum: ['admin', 'member'] }).notNull().default('member'),
  invitedBy: text('invited_by').notNull().references(() => users.id),
  status: text('status', { enum: ['pending', 'accepted', 'expired'] }).notNull().default('pending'),
  expiresAt: bigint('expires_at', { mode: 'number' }).notNull(),
  createdAt: bigint('created_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
},
(table) => ({
  tenantIdx: index('idx_team_inv_tenant').on(table.tenantId),
  emailIdx: index('idx_team_inv_email').on(table.email),
}));

export type TeamInvitation = typeof teamInvitations.$inferSelect;
export type NewTeamInvitation = typeof teamInvitations.$inferInsert;

// ── Creative Templates (模板市场) ──────────────────────────────

export const creativeTemplates = pgTable('creative_templates', {
  id:          text('id').primaryKey(),
  tenantId:    text('tenant_id'),
  name:        text('name').notNull(),
  slug:        text('slug').notNull().unique(),
  category:    text('category').notNull().default('productShowcase'),
  difficulty:  text('difficulty', { enum: ['beginner', 'intermediate', 'advanced'] }).notNull().default('beginner'),
  description: text('description').notNull().default(''),
  tags:        text('tags').notNull().default('[]'),         // JSON string[]
  aspectRatio: text('aspect_ratio').notNull().default('9:16'),
  durationMin: integer('duration_min').notNull().default(5),
  durationMax: integer('duration_max').notNull().default(15),
  metaJson:    text('meta_json').notNull().default('{}'),    // extra TemplateMeta fields
  useCount:    integer('use_count').notNull().default(0),
  rating:      real('rating').notNull().default(0),
  isPublic:    boolean('is_public').notNull().default(true),
  createdAt:   bigint('created_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
  updatedAt:   bigint('updated_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
  deletedAt:   bigint('deleted_at', { mode: 'number' }),
  createdBy:   text('created_by'),
},
(table) => ({
  categoryIdx: index('idx_creative_templates_category').on(table.category),
  publicIdx:   index('idx_creative_templates_public').on(table.isPublic, table.category),
}));

export type CreativeTemplate = typeof creativeTemplates.$inferSelect;
export type NewCreativeTemplate = typeof creativeTemplates.$inferInsert;

// ── Vector Embeddings (pgvector — semantic search) ────────────
// Requires: CREATE EXTENSION IF NOT EXISTS vector;
// Recommended index (add via migration after initial table creation):
//   CREATE INDEX ON vector_embeddings USING hnsw (embedding vector_cosine_ops);

export const vectorEmbeddings = pgTable('vector_embeddings', {
  id: text('id').primaryKey(),       // entity ID (e.g. asset ID)
  entityType: text('entity_type').notNull().default('asset'), // 'asset' | 'script' | ...
  embedding: pgVector('embedding', { dimensions: 1536 }).notNull(),
  metadata: text('metadata').notNull().default('{}'), // JSON: additional lookup fields
  createdAt: bigint('created_at', { mode: 'number' }).notNull().default(sql`extract(epoch from now())::bigint * 1000`),
},
(table) => ({
  entityTypeIdx: index('idx_vec_entity_type').on(table.entityType),
}));

export type VectorEmbedding = typeof vectorEmbeddings.$inferSelect;
export type NewVectorEmbedding = typeof vectorEmbeddings.$inferInsert;
