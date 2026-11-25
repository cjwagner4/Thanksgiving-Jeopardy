import pg from "pg";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("DATABASE_URL is not set. Add a Postgres database and reference its DATABASE_URL.");
  process.exit(1);
}

// Railway's internal Postgres URL doesn't use SSL; public proxy URLs do.
const needsSsl = /sslmode=require/.test(connectionString) || /proxy\.rlwy\.net/.test(connectionString);

export const pool = new pg.Pool({
  connectionString,
  ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
  max: 5,
});

export const query = (text, params) => pool.query(text, params);

export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

// The schema is created on startup, so a fresh database needs no setup step.
export async function migrate() {
  await query(`
    CREATE TABLE IF NOT EXISTS families (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      code CHAR(4) NOT NULL UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS categories (
      id SERIAL PRIMARY KEY,
      family_id INTEGER NOT NULL REFERENCES families(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      prompt TEXT NOT NULL DEFAULT '',
      example TEXT NOT NULL DEFAULT '',
      position INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS categories_family_idx ON categories(family_id);

    CREATE TABLE IF NOT EXISTS players (
      id SERIAL PRIMARY KEY,
      family_id INTEGER NOT NULL REFERENCES families(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      name_key TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE (family_id, name_key)
    );

    CREATE TABLE IF NOT EXISTS submissions (
      id SERIAL PRIMARY KEY,
      player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
      category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
      raw_text TEXT NOT NULL,
      clue_text TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS submissions_player_idx ON submissions(player_id);

    CREATE TABLE IF NOT EXISTS games (
      id SERIAL PRIMARY KEY,
      family_id INTEGER NOT NULL REFERENCES families(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      rows_per_category INTEGER NOT NULL,
      per_player INTEGER NOT NULL DEFAULT 1,
      wrong_penalty BOOLEAN NOT NULL DEFAULT false,
      categories JSONB NOT NULL,
      current_team_id INTEGER,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS teams (
      id SERIAL PRIMARY KEY,
      game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      color TEXT NOT NULL,
      position INTEGER NOT NULL,
      score INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS team_players (
      game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
      team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      player_id INTEGER REFERENCES players(id) ON DELETE SET NULL,
      player_name TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS team_players_game_idx ON team_players(game_id);

    CREATE TABLE IF NOT EXISTS clues (
      id SERIAL PRIMARY KEY,
      game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      col_idx INTEGER NOT NULL,
      row_idx INTEGER NOT NULL,
      value INTEGER NOT NULL,
      submission_id INTEGER REFERENCES submissions(id) ON DELETE SET NULL,
      clue_text TEXT NOT NULL,
      answer_name TEXT NOT NULL,
      submitter_player_id INTEGER REFERENCES players(id) ON DELETE SET NULL,
      locked_team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL,
      used BOOLEAN NOT NULL DEFAULT false,
      result JSONB
    );
    CREATE INDEX IF NOT EXISTS clues_game_idx ON clues(game_id);
    CREATE INDEX IF NOT EXISTS clues_submission_idx ON clues(submission_id);

    CREATE TABLE IF NOT EXISTS ai_calls (
      id SERIAL PRIMARY KEY,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      family_id INTEGER REFERENCES families(id) ON DELETE SET NULL,
      family_name TEXT,
      player_name TEXT,
      model TEXT,
      entries INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      input_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      error TEXT
    );
    CREATE INDEX IF NOT EXISTS ai_calls_created_idx ON ai_calls(created_at DESC);
  `);
}
