import type { MigrationBuilder } from "node-pg-migrate";

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable("session", {
    // connect-pg-simple expects this column to be named sid.
    sid: {
      type: "varchar",
      notNull: true,
      primaryKey: true,
    },
    sess: {
      type: "json",
      notNull: true,
    },
    expire: {
      type: "timestamp",
      notNull: true,
    },
  });

  pgm.createIndex("session", "expire");
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropTable("session");
}
