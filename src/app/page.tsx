"use client";

import { PlanetView } from "@/components/planet/PlanetView";
import { Starfield } from "@/components/planet/Starfield";
import { listEmotions } from "@/lib/emotion/repository";
import { mapEmotion } from "@/lib/emotion/mapEmotion";
import type { EmotionRecord } from "@/lib/emotion/types";
import { companionById, getMoodCompanion, type MoodCompanionId } from "@/lib/mood/companion";
import { getDollFamily, type DollFamily } from "@/lib/doll/dolls";
import { useEffect, useState } from "react";

export default function HomePage() {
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

  return (
    <main className="planet-scene planet-scene-mountain relative isolate flex min-h-[calc(100dvh-4rem)] flex-col md:min-h-dvh">
      <Starfield />
      <div className="relative z-10 mx-auto flex w-full max-w-lg flex-1 flex-col gap-5 px-5 pb-28 pt-6 md:pb-10">
        <header className="text-center">
          <p className="text-[11px] tracking-[0.42em] text-on-surface-variant">伴语</p>
          <h1 className="mt-1 text-2xl font-medium">伴语星球</h1>
          <p className="mt-1 text-sm text-on-surface-variant">把感受留下，不必起一个准确的名字。</p>
        </header>
        <PlanetView
          visual={visual}
          family={family}
          character={companionId === "tender" ? "girl" : companionId ? "boy" : null}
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
