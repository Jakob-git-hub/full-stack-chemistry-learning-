// ---------------------------------------------------------------------------
// Abzeichen: Welche Plakette zu welchem Erfolg gehört und wie er auf Deutsch
// heißt, vorher als Aufgabe (todo), danach als Ergebnis (done).
// Die Regeln selbst (Schwelle, Fortschritt) stehen in UserProfileContext.
// ---------------------------------------------------------------------------
const LOOKS = {
  "first-molecule": { shape: "flask", todo: "Baue dein erstes Molekül.", done: "Dein erstes Molekül ist gebaut." },
  "organic-novice": {
    shape: "ring", name: "Organik-Einstieg",
    todo: "Schließe drei Lektionen in Organischer Chemie ab.", done: "Drei Lektionen in Organischer Chemie geschafft.",
  },
  "streak-7": {
    shape: "flame", name: "Sieben Tage am Stück",
    todo: "Lerne sieben Tage hintereinander.", done: "Sieben Tage hintereinander gelernt.",
  },
  "xp-100": { shape: "coin", todo: "Sammle 100 XP.", done: "Die ersten 100 XP sind gesammelt." },
  "perfect-lesson": {
    shape: "heart",
    todo: "Schließe eine Lektion mit allen drei Herzen ab.", done: "Eine Lektion mit allen drei Herzen geschafft.",
  },
};

const BY_RULE = { streak: "flame", xp: "coin", category_completed: "ring", perfect_lesson: "heart" };

export function lookOf(achievement) {
  const look = LOOKS[achievement.id] ?? {};
  return {
    shape: look.shape ?? BY_RULE[achievement.criterion?.type] ?? "flask",
    name: look.name ?? achievement.name,
    description: (achievement.unlocked ? look.done : look.todo) ?? achievement.description,
  };
}
