import type { MigrationBuilder } from "node-pg-migrate";

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.sql(`
    CREATE TABLE IF NOT EXISTS matches (
      id SERIAL PRIMARY KEY,
      status VARCHAR(20) NOT NULL
        CHECK (status IN ('waiting', 'active', 'finished')),
      current_player_id INT,
      winner_player_id INT,
      created_at TIMESTAMP DEFAULT NOW(),
      started_at TIMESTAMP,
      finished_at TIMESTAMP
    );
  `);

  pgm.sql(`
    CREATE TABLE IF NOT EXISTS players (
      id SERIAL PRIMARY KEY,
      match_id INT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
      user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      turn_order INT NOT NULL,
      joined_at TIMESTAMP DEFAULT NOW(),
      UNIQUE (match_id, user_id)
    );
  `);

  pgm.sql(`
    CREATE INDEX IF NOT EXISTS idx_players_match ON players (match_id);
  `);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.sql("DROP TABLE IF EXISTS players;");
  pgm.sql("DROP TABLE IF EXISTS matches;");
}
