import { pool } from "@workspace/db";

/**
 * Additive, restart-safe schema guard for optional per-answer poll feedback.
 * Existing polls remain valid; notes default to NULL and are only exposed after
 * a learner has submitted an auto-marked answer (or to the poll creator).
 */
export async function ensurePollCorrectionSchema(): Promise<void> {
  await pool.query(`ALTER TABLE chat_poll_options ADD COLUMN IF NOT EXISTS correction_note TEXT`);
  await pool.query(`ALTER TABLE poll_options ADD COLUMN IF NOT EXISTS correction_note TEXT`);
}
