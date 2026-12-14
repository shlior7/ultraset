ALTER TABLE "agent_sessions" ADD COLUMN "host_id" text;--> statement-breakpoint
ALTER TABLE "agent_sessions" ADD COLUMN "host_workspace_id" uuid;--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "title" text;--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "model" text;--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "effort" text;--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "chat_color" text;--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "next_move" text;--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "next_move_reason" text;--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "next_move_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "local_host_id" text;--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "local_project_id" uuid;