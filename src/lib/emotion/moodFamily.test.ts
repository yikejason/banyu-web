import { expect, test } from "vitest";
import { moodFamilyForHue } from "./moodFamily";
import { KIND_VISUAL } from "./mapEmotion";

test("nine emotion hues fall into the three mood families", () => {
  // 金：暖光 / 风环
  expect(moodFamilyForHue(KIND_VISUAL.joy.hue)).toBe("gold");
  expect(moodFamilyForHue(KIND_VISUAL.anxious.hue)).toBe("gold");
  // 蓝：静海 / 潮汐 / 层云 / 虚空 / 未名
  expect(moodFamilyForHue(KIND_VISUAL.calm.hue)).toBe("blue");
  expect(moodFamilyForHue(KIND_VISUAL.sad.hue)).toBe("blue");
  expect(moodFamilyForHue(KIND_VISUAL.mixed.hue)).toBe("blue");
  expect(moodFamilyForHue(KIND_VISUAL.empty.hue)).toBe("blue");
  expect(moodFamilyForHue(KIND_VISUAL.unspoken.hue)).toBe("blue");
  // 红：裂焰 / 薄暮(粉)
  expect(moodFamilyForHue(KIND_VISUAL.angry.hue)).toBe("red");
  expect(moodFamilyForHue(KIND_VISUAL.tender.hue)).toBe("red");
});
