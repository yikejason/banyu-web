// 星球情绪 → 人物心情光圈三色系（2026-12-07 用户需求：参考图心情选择概念图，
// 星球页人物脚下光圈颜色跟随选中星球）：
// 蓝=忧伤情绪低落 / 金=情绪平稳自然 / 红=愤怒情绪紧张。
// 按星球色相就近归入三系；九种情绪的归属：
//   金：暖光48(joy)、风环30(anxious)
//   蓝：静海200(calm)、潮汐230(sad)、层云180(mixed)、虚空260(empty)、未名270(unspoken)
//   红：裂焰12(angry)、薄暮320(tender 粉→红系)
export type MoodFamily = "blue" | "gold" | "red";

export function moodFamilyForHue(hue: number): MoodFamily {
  if (hue >= 315 || hue < 25) return "red";
  if (hue < 75) return "gold";
  return "blue";
}
