const XP_PER_LEVEL = 100;

/** Wie weit es zum nächsten Level ist: fehlende XP und geschaffter Anteil (0 bis 1). */
export function levelProgress(xp = 0, level = 1) {
  const left = Math.max(0, level * XP_PER_LEVEL - xp);
  return { left, value: left === 0 ? 1 : (xp % XP_PER_LEVEL) / XP_PER_LEVEL };
}
