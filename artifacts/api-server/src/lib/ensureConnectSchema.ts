import { pool } from "@workspace/db";
import { ensureProfileHubSchema } from "./ensureProfileHubSchema.js";

let ensured = false;

export async function ensureConnectSchema(): Promise<void> {
  if (ensured) return;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Assignment reference material is visible by default; teachers can persistently hide it.
    await client.query("ALTER TABLE assignments ADD COLUMN IF NOT EXISTS reference_material_hidden boolean NOT NULL DEFAULT false");

    // Add optional hand-raise media reference without rewriting existing records.
    await client.query("ALTER TABLE hand_raises ADD COLUMN IF NOT EXISTS media_url text");
    await client.query("ALTER TABLE hand_raises ADD COLUMN IF NOT EXISTS media_owned boolean NOT NULL DEFAULT false");

    // Durable fallback for small media uploads when object storage credentials are
    // unavailable. Chunks cap row sizes and make uploads atomic across failures.
    // Existing media tables and keys remain unchanged.
    await client.query(`CREATE TABLE IF NOT EXISTS media_object_chunks (
      storage_key text NOT NULL,
      mime_type text NOT NULL,
      size_bytes bigint NOT NULL CHECK (size_bytes >= 0),
      chunk_index integer NOT NULL CHECK (chunk_index >= 0),
      data bytea NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (storage_key, chunk_index)
    )`);
    // Existing installations may have this fallback table without created_at.
    // CREATE TABLE IF NOT EXISTS does not reconcile columns on existing tables.
    await client.query("ALTER TABLE media_object_chunks ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now()");
    await client.query(`CREATE INDEX IF NOT EXISTS media_object_chunks_created_idx ON media_object_chunks(created_at)`);
    await client.query(`CREATE TABLE IF NOT EXISTS api_idempotency_records (
      user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      idempotency_key text NOT NULL,
      request_hash char(64) NOT NULL,
      state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','complete')),
      response_status integer,
      response_body jsonb,
      created_at timestamptz NOT NULL DEFAULT now(),
      expires_at timestamptz NOT NULL DEFAULT (now() + interval '90 days'),
      PRIMARY KEY (user_id,idempotency_key)
    )`);
    await client.query("CREATE INDEX IF NOT EXISTS api_idempotency_expiry_idx ON api_idempotency_records(expires_at)");
    // Keep server replay protection at least as long as web and Android queued submissions.
    // Extend existing 60-day records before pruning so startup cannot erase a valid 90-day key.
    await client.query("ALTER TABLE api_idempotency_records ALTER COLUMN expires_at SET DEFAULT (now() + interval '90 days')");
    await client.query("UPDATE api_idempotency_records SET expires_at=created_at+interval '90 days' WHERE expires_at < created_at+interval '90 days' AND created_at > now()-interval '90 days'");
    await client.query("DELETE FROM api_idempotency_records WHERE expires_at < now()");
    await client.query(`CREATE TABLE IF NOT EXISTS resumable_upload_sessions (
      id uuid PRIMARY KEY,
      user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      file_name text NOT NULL,
      mime_type text NOT NULL,
      total_bytes bigint NOT NULL CHECK(total_bytes > 0 AND total_bytes <= 262144000),
      chunk_bytes integer NOT NULL CHECK(chunk_bytes > 0),
      status text NOT NULL DEFAULT 'uploading' CHECK(status IN ('uploading','complete')),
      created_at timestamptz NOT NULL DEFAULT now(),
      expires_at timestamptz NOT NULL
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS resumable_upload_chunks (
      session_id uuid NOT NULL REFERENCES resumable_upload_sessions(id) ON DELETE CASCADE,
      chunk_index integer NOT NULL CHECK(chunk_index >= 0),
      byte_offset bigint NOT NULL CHECK(byte_offset >= 0),
      data bytea NOT NULL,
      sha256 char(64) NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY(session_id,chunk_index)
    )`);
    await client.query("ALTER TABLE resumable_upload_sessions ADD COLUMN IF NOT EXISTS storage_key text");
    await client.query("ALTER TABLE resumable_upload_sessions ADD COLUMN IF NOT EXISTS media_url text");
    await client.query("ALTER TABLE resumable_upload_sessions ADD COLUMN IF NOT EXISTS completed_at timestamptz");
    await client.query("CREATE INDEX IF NOT EXISTS resumable_upload_expiry_idx ON resumable_upload_sessions(expires_at)");
    await client.query("DELETE FROM resumable_upload_sessions WHERE expires_at < now()");


    // The CI database and some fresh deployments may contain the core users table
    // without the optional notifications table. Create the canonical table first,
    // then safely extend it. This is idempotent and matches lib/db schema.
    await client.query(`CREATE TABLE IF NOT EXISTS notifications (
      id serial PRIMARY KEY,
      recipient_id integer,
      title text NOT NULL,
      message text NOT NULL,
      link text,
      type text NOT NULL DEFAULT 'general',
      is_read boolean NOT NULL DEFAULT false,
      push_sent_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
    await client.query(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS link text`);
    await client.query(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS push_sent_at timestamptz`);
    await client.query(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS push_attempts integer NOT NULL DEFAULT 0`);
    await client.query(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS push_next_attempt_at timestamptz`);
    await client.query(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS push_last_error text`);
    // Push subscription storage must exist before the push-test endpoint accepts registrations.
    await client.query(`CREATE TABLE IF NOT EXISTS push_subscriptions (
      id serial PRIMARY KEY,
      user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      endpoint text NOT NULL,
      p256dh text NOT NULL,
      auth text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    )`);
    await client.query(`CREATE UNIQUE INDEX IF NOT EXISTS push_subscriptions_endpoint_key ON push_subscriptions(endpoint)`);
    await client.query(`CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON push_subscriptions(user_id)`);
    await client.query(`ALTER TABLE poll_questions ADD COLUMN IF NOT EXISTS image_url text`);
    // Additive, idempotent group profile fields; existing groups remain intact.
    await client.query(`ALTER TABLE study_groups ADD COLUMN IF NOT EXISTS grade text`);
    await client.query(`ALTER TABLE study_groups ADD COLUMN IF NOT EXISTS topic text`);
    await client.query(`ALTER TABLE study_groups ADD COLUMN IF NOT EXISTS cover_image_url text`);

    await client.query(`CREATE TABLE IF NOT EXISTS lesson_requests (
      id serial PRIMARY KEY,
      prefect_id integer NOT NULL REFERENCES users(id),
      teacher_id integer NOT NULL REFERENCES users(id),
      topic text NOT NULL,
      notes text,
      preferred_date text,
      status text NOT NULL DEFAULT 'pending',
      teacher_reply text,
      response_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS group_member_controls (
      id serial PRIMARY KEY,
      group_id integer NOT NULL REFERENCES study_groups(id),
      user_id integer NOT NULL REFERENCES users(id),
      blocked boolean NOT NULL DEFAULT false,
      media_blocked boolean NOT NULL DEFAULT false,
      suspended boolean NOT NULL DEFAULT false,
      muted boolean NOT NULL DEFAULT false,
      can_manage_settings boolean NOT NULL DEFAULT false,
      reason text,
      updated_by integer REFERENCES users(id),
      updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE(group_id, user_id)
    )`);
    // Upgrade an existing table without assuming it was just created.
    await client.query(`ALTER TABLE group_member_controls ADD COLUMN IF NOT EXISTS can_manage_settings boolean NOT NULL DEFAULT false`);
    await client.query(`CREATE TABLE IF NOT EXISTS group_settings (
      id serial PRIMARY KEY,
      group_id integer NOT NULL REFERENCES study_groups(id),
      rules text,
      announcements_only boolean NOT NULL DEFAULT false,
      allow_polls boolean NOT NULL DEFAULT true,
      allow_media boolean NOT NULL DEFAULT true,
      max_members integer NOT NULL DEFAULT 1024,
      updated_by integer REFERENCES users(id),
      updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE(group_id)
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS chat_polls (
      id serial PRIMARY KEY,
      group_id integer REFERENCES study_groups(id),
      creator_id integer NOT NULL REFERENCES users(id),
      question text NOT NULL,
      allow_multiple boolean NOT NULL DEFAULT false,
      anonymous boolean NOT NULL DEFAULT false,
      closed boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
    await client.query(`ALTER TABLE chat_polls ADD COLUMN IF NOT EXISTS auto_mark boolean NOT NULL DEFAULT false`);
    await client.query(`ALTER TABLE chat_polls ADD COLUMN IF NOT EXISTS correct_option_id integer`);
    await client.query(`CREATE TABLE IF NOT EXISTS chat_poll_options (
      id serial PRIMARY KEY,
      poll_id integer NOT NULL REFERENCES chat_polls(id),
      label text NOT NULL
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS chat_poll_votes (
      id serial PRIMARY KEY,
      poll_id integer NOT NULL REFERENCES chat_polls(id),
      option_id integer NOT NULL REFERENCES chat_poll_options(id),
      user_id integer NOT NULL REFERENCES users(id),
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE(poll_id, option_id, user_id)
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS chat_broadcasts (
      id serial PRIMARY KEY,
      sender_id integer NOT NULL REFERENCES users(id),
      name text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS chat_broadcast_recipients (
      id serial PRIMARY KEY,
      broadcast_id integer NOT NULL REFERENCES chat_broadcasts(id),
      user_id integer NOT NULL REFERENCES users(id),
      UNIQUE(broadcast_id, user_id)
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS chat_communities (
      id serial PRIMARY KEY,
      name text NOT NULL,
      description text,
      owner_id integer NOT NULL REFERENCES users(id),
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS chat_community_groups (
      id serial PRIMARY KEY,
      community_id integer NOT NULL REFERENCES chat_communities(id),
      group_id integer NOT NULL REFERENCES study_groups(id),
      UNIQUE(community_id, group_id)
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS follows (
      id serial PRIMARY KEY,
      follower_id integer NOT NULL REFERENCES users(id),
      target_type text NOT NULL,
      target_user_id integer REFERENCES users(id),
      target_key text,
      target_name text NOT NULL,
      notifications_enabled boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE(follower_id, target_type, target_user_id, target_key)
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS notification_preferences (
      id serial PRIMARY KEY,
      user_id integer NOT NULL UNIQUE REFERENCES users(id),
      push_enabled boolean NOT NULL DEFAULT true,
      sound_enabled boolean NOT NULL DEFAULT true,
      follow_notifications_enabled boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS content_comments (
      id serial PRIMARY KEY,
      author_id integer NOT NULL REFERENCES users(id),
      content_type text NOT NULL,
      content_id integer NOT NULL,
      body text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS moderation_actions (
      id serial PRIMARY KEY,
      actor_id integer NOT NULL REFERENCES users(id),
      target_user_id integer NOT NULL REFERENCES users(id),
      action text NOT NULL,
      note text,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
    await client.query("COMMIT");
    ensured = true;
    await ensureProfileHubSchema();
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
