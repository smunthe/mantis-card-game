export const shuffle = <T>(items: readonly T[]): T[] => {
  const shuffled = [...items];

  // TODO(m10): Use this helper in the future POST /api/matches/:matchId/start flow.
  // Start-game should load lookup cards, shuffle them, assign opening hands, leave the
  // rest in draw_pile, and set the first current player once at least 2 players have joined.
  for (let currentIndex = shuffled.length - 1; currentIndex > 0; currentIndex -= 1) {
    const randomIndex = Math.floor(Math.random() * (currentIndex + 1));
    const currentItem = shuffled[currentIndex] as T;
    const randomItem = shuffled[randomIndex] as T;

    shuffled[currentIndex] = randomItem;
    shuffled[randomIndex] = currentItem;
  }

  return shuffled;
};
