import type { MigrationBuilder } from "node-pg-migrate";

export async function up(pgm: MigrationBuilder): Promise<void> {
  const colors = ["red", "orange", "yellow", "green", "blue", "purple", "pink"];

  const rows: string[] = [];

  for (const actualColor of colors) {
    const otherColors = colors.filter((color) => color !== actualColor);

    for (let i = 0; i < otherColors.length; i++) {
      for (let j = i + 1; j < otherColors.length; j++) {
        const backColors = [actualColor, otherColors[i], otherColors[j]];

        rows.push(
          `('${actualColor}', '${backColors[0]}', '${backColors[1]}', '${backColors[2]}')`
        );
      }
    }
  }

  pgm.sql(`
    DELETE FROM game_cards;
    DELETE FROM cards;

    INSERT INTO cards (
      actual_color,
      back_color_1,
      back_color_2,
      back_color_3
    ) VALUES
    ${rows.join(",\n")};
  `);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.sql(`
    DELETE FROM game_cards;
    DELETE FROM cards;
  `);
}