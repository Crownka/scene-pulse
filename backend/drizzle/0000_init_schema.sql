CREATE TYPE "public"."clock_visibility" AS ENUM('public', 'hidden');--> statement-breakpoint
CREATE TYPE "public"."event_visibility" AS ENUM('public', 'gm_only');--> statement-breakpoint
CREATE TYPE "public"."participant_role" AS ENUM('gm', 'player');--> statement-breakpoint
CREATE TYPE "public"."scene_mood" AS ENUM('prep', 'infiltration', 'alert', 'escape');--> statement-breakpoint
CREATE TYPE "public"."session_event_type" AS ENUM('dice_roll', 'clock_updated', 'scene_changed', 'system_note');--> statement-breakpoint
CREATE TABLE "clocks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"title" text NOT NULL,
	"segments" integer NOT NULL,
	"filled" integer DEFAULT 0 NOT NULL,
	"visibility" "clock_visibility" DEFAULT 'public' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clocks_segments_valid_check" CHECK ("clocks"."segments" IN (4, 6, 8)),
	CONSTRAINT "clocks_filled_range_check" CHECK ("clocks"."filled" >= 0 AND "clocks"."filled" <= "clocks"."segments")
);
--> statement-breakpoint
CREATE TABLE "participants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"nickname" text NOT NULL,
	"role" "participant_role" NOT NULL,
	"is_online" boolean DEFAULT false NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scenes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"title" text NOT NULL,
	"mood" "scene_mood" NOT NULL,
	"audio_url" text,
	"gm_notes" text DEFAULT '' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"actor_name" text NOT NULL,
	"type" "session_event_type" NOT NULL,
	"payload" jsonb NOT NULL,
	"visibility" "event_visibility" DEFAULT 'public' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invite_code" varchar(16) NOT NULL,
	"title" text NOT NULL,
	"system_name" text NOT NULL,
	"active_scene_id" uuid,
	"current_mood" "scene_mood" DEFAULT 'prep' NOT NULL,
	"gm_secret_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_invite_code_unique" UNIQUE("invite_code")
);
--> statement-breakpoint
ALTER TABLE "clocks" ADD CONSTRAINT "clocks_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participants" ADD CONSTRAINT "participants_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scenes" ADD CONSTRAINT "scenes_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_events" ADD CONSTRAINT "session_events_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_active_scene_id_scenes_id_fk" FOREIGN KEY ("active_scene_id") REFERENCES "public"."scenes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "clocks_session_id_idx" ON "clocks" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "participants_session_id_idx" ON "participants" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "scenes_session_order_idx" ON "scenes" USING btree ("session_id","sort_order");--> statement-breakpoint
CREATE INDEX "session_events_session_created_idx" ON "session_events" USING btree ("session_id","created_at");