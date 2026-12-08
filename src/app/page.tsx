"use client";

import { useCoverGate } from "@/components/cover/CoverGate";
import { PlanetView } from "@/components/planet/PlanetView";
import { Starfield } from "@/components/planet/Starfield";
import { PlanetWelcomeVoice } from "@/components/planet/PlanetWelcomeVoice";
import { listEmotions } from "@/lib/emotion/repository";
import { mapEmotion } from "@/lib/emotion/mapEmotion";
import { moodFamilyForHue } from "@/lib/emotion/moodFamily";
import type { EmotionRecord } from "@/lib/emotion/types";
import { companionById, getMoodCompanion, type MoodCompanionId } from "@/lib/mood/companion";
import { getDollFamily, type DollFamily } from "@/lib/doll/dolls";
import { useEffect, useState } from "react";

/* 入场标题（2026-12-08 用户「删掉伴语星球标题，替换为每个星球进入的文字：
   橙光（常态）/蓝漠（忧伤）/赤焰（愤怒），放大有艺术感」）：进入哪颗星球
   就显示它的名字与状态；accent 色与娃娃 ring 色一致（见 dolls.ts） */
const ENTRY_TEXT: Record<DollFamily, { name: string; state: string }> = {
  gold: { name: "橙光", state: "常态" },
  blue: { name: "蓝漠", state: "忧伤" },
  red: { name: "赤焰", state: "愤怒" },
};

export default function HomePage() {
  const { returnToCover } = useCoverGate();
  const [current, setCurrent] = useState<EmotionRecord | null>(null);
  const [history, setHistory] = useState<EmotionRecord[]>([]);
  const [companionId, setCompanionId] = useState<MoodCompanionId | null>(null);
  const [family, setFamily] = useState<DollFamily | null>(null);

  useEffect(() => {
    setCompanionId(getMoodCompanion());
    // 所选星球的三色系（澄光=金 / 蓝漠=蓝 / 赤焰=红）：脚下光环与身上
    // 能量轮廓（填充/光带/描边）都跟随它（2026-12-08 用户需求）
    setFamily(getDollFamily());
    listEmotions().then((list) => {
      setHistory(list);
      setCurrent(list[0] ?? null);
    });
  }, []);

  const figure = companionId ? companionById(companionId) : null;
  const visual =
    current?.visual ??
    mapEmotion({ intensity: 3, kind: figure?.kind ?? "unspoken" });
  // 标题色系与 PlanetView 同规则：优先所选星球，没选过（老用户/直接进）按情绪 hue 推断
  const entryFamily = family ?? moodFamilyForHue(visual.hue);
  const entry = ENTRY_TEXT[entryFamily];
  const character: "boy" | "girl" | null =
    companionId === "tender" ? "girl" : companionId ? "boy" : null;

  return (
    <main className="planet-scene planet-scene-mountain relative isolate flex min-h-[calc(100dvh-4rem)] flex-col md:min-h-dvh">
      <Starfield />
      {/* 进入/切换星球：厚重人声欢迎语（欢迎进入——XX心境，见 welcomeVoice.ts） */}
      <PlanetWelcomeVoice family={entryFamily} />
      {/* 返回封面首页重新走选择流程（查看 24h 心境冷却状态或满 24h 更换心境） */}
      <button
        type="button"
        onClick={returnToCover}
        className="planet-back-home"
        aria-label="返回首页"
      >
        <svg viewBox="0 0 20 20" fill="none" aria-hidden className="h-3.5 w-3.5">
          <path
            d="M12.5 4.5L7 10l5.5 5.5"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span>返回首页</span>
      </button>
      <div className="relative z-10 mx-auto flex w-full max-w-lg flex-1 flex-col gap-5 px-5 pb-28 pt-6 md:pb-10">
        <header className="planet-entry-head text-center">
          <h1 className={`planet-entry-title mood-${entryFamily}`}>
            <span className="planet-entry-name">{entry.name}</span>
            <span className="planet-entry-state">{entry.state}</span>
          </h1>
        </header>
        <PlanetView
          visual={visual}
          family={family}
          character={character}
          traces={history.slice(0, 8).map((record) => ({
            id: record.id,
            hue: record.visual.hue,
            label: record.visual.label,
          }))}
          activeId={current?.id}
          onSelect={(id) => {
            const next = history.find((record) => record.id === id);
            if (next) setCurrent(next);
          }}
        />
      </div>
    </main>
  );
}
