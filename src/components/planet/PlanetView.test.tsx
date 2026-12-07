/** @vitest-environment jsdom */
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { mapEmotion } from "@/lib/emotion/mapEmotion";
import { moodFamilyForHue } from "@/lib/emotion/moodFamily";
import { PlanetView } from "./PlanetView";

test("history traces appear as named orbit lights", () => {
  render(
    <PlanetView
      visual={mapEmotion({ intensity: 3, kind: "calm" })}
      traces={[{ id: "a", hue: 48, label: "暖光" }]}
    />,
  );

  expect(screen.getByRole("button", { name: "暖光" })).toBeTruthy();
  // 情绪文字（暖光/静海等）已从画面移除（2026-12-07 用户要求），只留在轨迹圆点的 title 里
  expect(screen.queryByText("静海")).toBeNull();
});

test("doll orb was removed from the planet stage", () => {
  // 2026-12-07 用户要求去掉能量球：无论从娃娃选择还是男女选择进入都不渲染
  const { container } = render(
    <PlanetView visual={mapEmotion({ intensity: 3, kind: "joy" })} />,
  );

  expect(container.querySelector(".orb-halo")).toBeNull();
  expect(container.querySelector(".energy-orb")).toBeNull();
});

test("mood character joins with the ripple stack and follows the planet mood family", () => {
  const { container, unmount } = render(
    <PlanetView
      visual={mapEmotion({ intensity: 3, kind: "joy" })}
      character="boy"
    />,
  );

  const figure = container.querySelector(".planet-figure");
  expect(figure).toBeTruthy();
  // 暖光(joy, hue 48) → 金色系；男生走路帧 + 涟漪/星星全套在场
  expect(figure!.className).toContain("mood-gold");
  expect(figure!.className).toContain("pl-char-boy");
  expect(figure!.querySelectorAll(".gender-ripple i").length).toBe(6); // 主环 3 + 倒影 3
  expect(figure!.querySelector(".gender-ripple-stars")).toBeTruthy();
  expect(figure!.querySelector(".gender-ripple-dent")).toBeTruthy();
  unmount();

  const { container: girlContainer } = render(
    <PlanetView
      visual={mapEmotion({ intensity: 3, kind: "sad" })} // 潮汐 hue 230 → 蓝色系
      character="girl"
    />,
  );
  const girlFigure = girlContainer.querySelector(".planet-figure");
  expect(girlFigure!.className).toContain("mood-blue");
  expect(girlFigure!.className).toContain("pl-char-girl");
});

test("no character renders without a companion", () => {
  const { container } = render(
    <PlanetView visual={mapEmotion({ intensity: 3, kind: "joy" })} />,
  );

  expect(container.querySelector(".planet-figure")).toBeNull();
});

test("mood family mapping covers the hue wheel", () => {
  expect(moodFamilyForHue(48)).toBe("gold");
  expect(moodFamilyForHue(30)).toBe("gold");
  expect(moodFamilyForHue(200)).toBe("blue");
  expect(moodFamilyForHue(230)).toBe("blue");
  expect(moodFamilyForHue(12)).toBe("red");
  expect(moodFamilyForHue(320)).toBe("red");
  // 环绕边界
  expect(moodFamilyForHue(0)).toBe("red");
  expect(moodFamilyForHue(25)).toBe("gold");
  expect(moodFamilyForHue(75)).toBe("blue");
  expect(moodFamilyForHue(315)).toBe("red");
});
