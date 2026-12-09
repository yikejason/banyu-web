export type MoodFamily = "red" | "gold" | "blue";

/**
 * 把色相环归入三个光效家族：
 * red   [0, 25) ∪ [315, 360)
 * gold  [25, 75)
 * blue  [75, 315)
 */
export function moodFamilyForHue(hue: number): MoodFamily {
  const h = ((hue % 360) + 360) % 360;
  if (h < 25) return "red";
  if (h < 75) return "gold";
  if (h < 315) return "blue";
  return "red";
}
