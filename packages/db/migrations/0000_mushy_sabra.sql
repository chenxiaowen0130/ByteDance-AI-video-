CREATE TABLE IF NOT EXISTS "api_keys" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"key_hash" text NOT NULL,
	"prefix" text NOT NULL,
	"scopes" text DEFAULT '["*"]' NOT NULL,
	"last_used_at" bigint,
	"expires_at" bigint,
	"revoked_at" bigint,
	"created_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "assets" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text,
	"project_id" text NOT NULL,
	"file_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"file_path" text NOT NULL,
	"public_url" text NOT NULL,
	"file_size" integer DEFAULT 0 NOT NULL,
	"metadata" text DEFAULT '{}' NOT NULL,
	"embedding" text,
	"created_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL,
	"deleted_at" bigint,
	"created_by" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "attribution_events" (
	"id" text PRIMARY KEY NOT NULL,
	"event_type" text NOT NULL,
	"factors" text DEFAULT '{}' NOT NULL,
	"created_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "bgm_assignments" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"script_id" text NOT NULL,
	"track_id" text NOT NULL,
	"volume" real DEFAULT 0.35 NOT NULL,
	"fade_in" integer DEFAULT 2 NOT NULL,
	"fade_out" integer DEFAULT 3 NOT NULL,
	"created_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL,
	"updated_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL,
	CONSTRAINT "bgm_assignments_script_id_unique" UNIQUE("script_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "clip_plans" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"script_id" text NOT NULL,
	"plan_json" text DEFAULT '{}' NOT NULL,
	"status" text DEFAULT 'assembling' NOT NULL,
	"error_message" text,
	"created_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL,
	"updated_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL,
	CONSTRAINT "clip_plans_script_id_unique" UNIQUE("script_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "cold_start_bundles" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"project_id" text NOT NULL,
	"campaign_goal" text DEFAULT '' NOT NULL,
	"product_title" text DEFAULT '' NOT NULL,
	"product_category" text DEFAULT 'generic' NOT NULL,
	"target_audience" text DEFAULT 'general' NOT NULL,
	"bundle_size" integer DEFAULT 3 NOT NULL,
	"variants_json" text DEFAULT '[]' NOT NULL,
	"status" text DEFAULT 'generating' NOT NULL,
	"created_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "compliance_reviews" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"script_id" text NOT NULL,
	"status" text DEFAULT 'checking' NOT NULL,
	"issues_json" text DEFAULT '[]' NOT NULL,
	"checked_at" bigint,
	"created_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "creative_templates" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"category" text DEFAULT 'productShowcase' NOT NULL,
	"difficulty" text DEFAULT 'beginner' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"tags" text DEFAULT '[]' NOT NULL,
	"aspect_ratio" text DEFAULT '9:16' NOT NULL,
	"duration_min" integer DEFAULT 5 NOT NULL,
	"duration_max" integer DEFAULT 15 NOT NULL,
	"meta_json" text DEFAULT '{}' NOT NULL,
	"use_count" integer DEFAULT 0 NOT NULL,
	"rating" real DEFAULT 0 NOT NULL,
	"is_public" boolean DEFAULT true NOT NULL,
	"created_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL,
	"updated_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL,
	"deleted_at" bigint,
	"created_by" text,
	CONSTRAINT "creative_templates_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "feedbacks" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"script_id" text NOT NULL,
	"user_id" text NOT NULL,
	"rating" integer NOT NULL,
	"reason" text,
	"category" text,
	"ai_prompt_used" text,
	"ai_model_used" text,
	"created_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "generated_assets" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text,
	"script_id" text NOT NULL,
	"scene_index" integer NOT NULL,
	"type" text NOT NULL,
	"volcengine_job_id" text,
	"local_path" text,
	"public_url" text,
	"generation_prompt" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"error_message" text,
	"created_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL,
	"completed_at" bigint,
	"deleted_at" bigint,
	"created_by" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "job_traces" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text,
	"job_id" text NOT NULL,
	"step" text NOT NULL,
	"status" text NOT NULL,
	"input_json" text,
	"output_json" text,
	"error_message" text,
	"latency_ms" integer,
	"created_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "plans" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"price_monthly" integer DEFAULT 0 NOT NULL,
	"quota_projects" integer DEFAULT 1 NOT NULL,
	"quota_videos_per_month" integer DEFAULT 3 NOT NULL,
	"quota_storage_mb" integer DEFAULT 100 NOT NULL,
	"max_video_duration" integer DEFAULT 60 NOT NULL,
	"max_resolution" text DEFAULT '720p' NOT NULL,
	"watermark_enabled" boolean DEFAULT true NOT NULL,
	"features" text DEFAULT '[]' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL,
	CONSTRAINT "plans_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "projects" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text,
	"name" text NOT NULL,
	"product_title" text DEFAULT '' NOT NULL,
	"product_url" text DEFAULT '' NOT NULL,
	"product_category" text DEFAULT 'generic' NOT NULL,
	"created_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL,
	"updated_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL,
	"deleted_at" bigint,
	"created_by" text,
	"updated_by" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "render_jobs" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text,
	"project_id" text NOT NULL,
	"script_id" text,
	"composition_json" text NOT NULL,
	"output_format" text DEFAULT 'mp4' NOT NULL,
	"output_resolution" text DEFAULT '1920x1080' NOT NULL,
	"output_path" text,
	"public_url" text,
	"status" text DEFAULT 'queued' NOT NULL,
	"progress" real DEFAULT 0 NOT NULL,
	"current_frame" integer DEFAULT 0 NOT NULL,
	"total_frames" integer DEFAULT 0 NOT NULL,
	"error_message" text,
	"retry_count" integer DEFAULT 0 NOT NULL,
	"created_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL,
	"started_at" bigint,
	"completed_at" bigint,
	"deleted_at" bigint,
	"created_by" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "scripts" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text,
	"project_id" text NOT NULL,
	"prompt" text NOT NULL,
	"product_title" text DEFAULT '' NOT NULL,
	"product_category" text DEFAULT 'generic' NOT NULL,
	"tone" text DEFAULT 'professional' NOT NULL,
	"target_audience" text DEFAULT 'general' NOT NULL,
	"duration_target" integer DEFAULT 15 NOT NULL,
	"style_preset" text DEFAULT 'commercial' NOT NULL,
	"script_json" text,
	"storyboard_json" text,
	"compositions_json" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"error_message" text,
	"created_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL,
	"updated_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL,
	"deleted_at" bigint,
	"created_by" text,
	"updated_by" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "subscriptions" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"plan_id" text NOT NULL,
	"stripe_subscription_id" text,
	"status" text DEFAULT 'active' NOT NULL,
	"current_period_start" bigint,
	"current_period_end" bigint,
	"cancel_at_period_end" boolean DEFAULT false NOT NULL,
	"created_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL,
	"updated_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "team_invitations" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"email" text NOT NULL,
	"role" text DEFAULT 'member' NOT NULL,
	"invited_by" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"expires_at" bigint NOT NULL,
	"created_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tenants" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"plan" text DEFAULT 'free' NOT NULL,
	"stripe_customer_id" text,
	"stripe_subscription_id" text,
	"quota_projects" integer DEFAULT 1 NOT NULL,
	"quota_storage_mb" integer DEFAULT 100 NOT NULL,
	"quota_videos_per_month" integer DEFAULT 3 NOT NULL,
	"created_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL,
	"updated_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL,
	CONSTRAINT "tenants_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "tts_jobs" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"script_id" text NOT NULL,
	"voice_type" text DEFAULT 'zh_female_shuangkuaisisi' NOT NULL,
	"speed_ratio" real DEFAULT 1 NOT NULL,
	"scenes_json" text DEFAULT '[]' NOT NULL,
	"srt_content" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"error_message" text,
	"created_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL,
	"completed_at" bigint
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "usage_records" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"user_id" text NOT NULL,
	"metric" text NOT NULL,
	"amount" integer DEFAULT 1 NOT NULL,
	"metadata" text DEFAULT '{}' NOT NULL,
	"period" text NOT NULL,
	"created_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "users" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"tenant_id" text,
	"role" text DEFAULT 'member' NOT NULL,
	"onboarding_completed" boolean DEFAULT false NOT NULL,
	"avatar_url" text,
	"created_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL,
	"updated_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL,
	"deleted_at" bigint,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "vector_embeddings" (
	"id" text PRIMARY KEY NOT NULL,
	"entity_type" text DEFAULT 'asset' NOT NULL,
	"embedding" vector(1536) NOT NULL,
	"metadata" text DEFAULT '{}' NOT NULL,
	"created_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "viral_templates" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"category" text DEFAULT 'generic' NOT NULL,
	"source_description" text NOT NULL,
	"source_url" text,
	"hook_type" text DEFAULT '' NOT NULL,
	"selling_points" text DEFAULT '[]' NOT NULL,
	"camera_motions" text DEFAULT '[]' NOT NULL,
	"style" text DEFAULT '' NOT NULL,
	"narration_pattern" text DEFAULT '' NOT NULL,
	"scene_breakdown" text DEFAULT '[]' NOT NULL,
	"estimated_duration" integer DEFAULT 15 NOT NULL,
	"created_at" bigint DEFAULT extract(epoch from now())::bigint * 1000 NOT NULL,
	"deleted_at" bigint,
	"created_by" text
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "assets" ADD CONSTRAINT "assets_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "bgm_assignments" ADD CONSTRAINT "bgm_assignments_script_id_scripts_id_fk" FOREIGN KEY ("script_id") REFERENCES "public"."scripts"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "clip_plans" ADD CONSTRAINT "clip_plans_script_id_scripts_id_fk" FOREIGN KEY ("script_id") REFERENCES "public"."scripts"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "cold_start_bundles" ADD CONSTRAINT "cold_start_bundles_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "compliance_reviews" ADD CONSTRAINT "compliance_reviews_script_id_scripts_id_fk" FOREIGN KEY ("script_id") REFERENCES "public"."scripts"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "feedbacks" ADD CONSTRAINT "feedbacks_script_id_scripts_id_fk" FOREIGN KEY ("script_id") REFERENCES "public"."scripts"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "feedbacks" ADD CONSTRAINT "feedbacks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "generated_assets" ADD CONSTRAINT "generated_assets_script_id_scripts_id_fk" FOREIGN KEY ("script_id") REFERENCES "public"."scripts"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "render_jobs" ADD CONSTRAINT "render_jobs_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "render_jobs" ADD CONSTRAINT "render_jobs_script_id_scripts_id_fk" FOREIGN KEY ("script_id") REFERENCES "public"."scripts"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "scripts" ADD CONSTRAINT "scripts_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "team_invitations" ADD CONSTRAINT "team_invitations_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "team_invitations" ADD CONSTRAINT "team_invitations_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "tts_jobs" ADD CONSTRAINT "tts_jobs_script_id_scripts_id_fk" FOREIGN KEY ("script_id") REFERENCES "public"."scripts"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "usage_records" ADD CONSTRAINT "usage_records_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "usage_records" ADD CONSTRAINT "usage_records_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_api_keys_user_id" ON "api_keys" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_api_keys_key_hash" ON "api_keys" USING btree ("key_hash");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_assets_project_id" ON "assets" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_assets_project_alive" ON "assets" USING btree ("project_id","deleted_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_attribution_events_type" ON "attribution_events" USING btree ("event_type");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_bgm_assignments_script_id" ON "bgm_assignments" USING btree ("script_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_clip_plans_script_id" ON "clip_plans" USING btree ("script_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_cold_start_bundles_project_id" ON "cold_start_bundles" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_compliance_reviews_script_id" ON "compliance_reviews" USING btree ("script_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_creative_templates_category" ON "creative_templates" USING btree ("category");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_creative_templates_public" ON "creative_templates" USING btree ("is_public","category");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_feedbacks_script_id" ON "feedbacks" USING btree ("script_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_feedbacks_user_id" ON "feedbacks" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_generated_assets_script_id" ON "generated_assets" USING btree ("script_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_job_traces_job_id" ON "job_traces" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_render_jobs_project_id" ON "render_jobs" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_render_jobs_script_id" ON "render_jobs" USING btree ("script_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_render_jobs_status_created" ON "render_jobs" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_scripts_project_id" ON "scripts" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_scripts_project_status_created" ON "scripts" USING btree ("project_id","status","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_subscriptions_tenant_id" ON "subscriptions" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_team_inv_tenant" ON "team_invitations" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_team_inv_email" ON "team_invitations" USING btree ("email");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_tts_jobs_script_id" ON "tts_jobs" USING btree ("script_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_tts_jobs_script_status" ON "tts_jobs" USING btree ("script_id","status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_usage_tenant_period" ON "usage_records" USING btree ("tenant_id","period");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_usage_metric" ON "usage_records" USING btree ("metric");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_vec_entity_type" ON "vector_embeddings" USING btree ("entity_type");