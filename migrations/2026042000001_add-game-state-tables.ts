import type { MigrationBuilder } from "node-pg-migrate";

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable("cards", {
    id: "id",
    actual_color: {
      type: "varchar(20)",
      notNull: true,
    },
    back_color_1: {
      type: "varchar(20)",
      notNull: true,
    },
    back_color_2: {
      type: "varchar(20)",
      notNull: true,
    },
    back_color_3: {
      type: "varchar(20)",
      notNull: true,
    },
  });

  pgm.createTable("game_cards", {
    match_id: {
      type: "integer",
      notNull: true,
      references: "matches",
      onDelete: "CASCADE",
    },
    card_id: {
      type: "integer",
      notNull: true,
      references: "cards",
      onDelete: "CASCADE",
    },
    player_id: {
      type: "integer",
      references: "players",
      onDelete: "CASCADE",
    },
    status: {
      type: "varchar(20)",
      notNull: true,
      check: "status IN ('draw_pile', 'tank', 'scored')",
    },
    pile_position: {
      type: "integer",
      notNull: true,
    },
    updated_at: {
      type: "timestamp",
      notNull: true,
      default: pgm.func("now()"),
    },
  });

  pgm.addConstraint("game_cards", "game_cards_pkey", {
    primaryKey: ["match_id", "card_id"],
  });

  pgm.createIndex("game_cards", "match_id", {
    name: "idx_game_cards_match",
  });

  pgm.sql(`
    WITH base_cards (actual_color, back_color_1, back_color_2, back_color_3) AS (
      VALUES
        ('red', 'blue', 'yellow', 'green'),
        ('blue', 'green', 'purple', 'red'),
        ('yellow', 'orange', 'pink', 'blue'),
        ('green', 'yellow', 'blue', 'purple'),
        ('purple', 'pink', 'green', 'orange'),
        ('orange', 'red', 'yellow', 'pink'),
        ('pink', 'purple', 'orange', 'green')
    )
    INSERT INTO cards (actual_color, back_color_1, back_color_2, back_color_3)
    SELECT actual_color, back_color_1, back_color_2, back_color_3
    FROM base_cards
    CROSS JOIN generate_series(1, 3);
  `);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropIndex("game_cards", "match_id", {
    name: "idx_game_cards_match",
  });
  pgm.dropTable("game_cards");
  pgm.dropTable("cards");
}
