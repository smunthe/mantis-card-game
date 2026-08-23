import type { MigrationBuilder } from "node-pg-migrate";

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable(
    "messages",
    {
      id: "id",
      match_id: {
        type: "integer",
        notNull: true,
        references: "matches",
        onDelete: "CASCADE",
      },
      player_id: {
        type: "integer",
        notNull: true,
        references: "players",
        onDelete: "CASCADE",
      },
      content: {
        type: "text",
        notNull: true,
      },
      sent_at: {
        type: "timestamp",
        notNull: true,
        default: pgm.func("now()"),
      },
    },
    { ifNotExists: true },
  );

  pgm.createIndex("messages", "match_id", {
    name: "idx_messages_match",
    ifNotExists: true,
  });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropIndex("messages", "match_id", {
    name: "idx_messages_match",
    ifExists: true,
  });
  pgm.dropTable("messages", { ifExists: true });
}
