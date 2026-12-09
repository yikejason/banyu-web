"use client";

import { useEffect } from "react";
import type { DollFamily } from "@/lib/doll/dolls";
import { playWelcomeVoice } from "@/lib/voice/welcomeVoice";

/* 星球页欢迎语触发器（2026-12-08 用户需求「进入星球页播放厚重人声欢迎语」）。
   渲染为 null，只负责在 family 变化（进入/切换星球）时播放：
   波纹炸开那一下出声——脚下涟漪 fx 层 key=family 重挂载，settle 动画
   1.1s ease-out（前段最猛），延迟 300ms 播放正好对齐炸开瞬间 */
export function PlanetWelcomeVoice({ family }: { family: DollFamily }) {
  useEffect(() => {
    let cancel = () => {};
    // 波纹炸开（.planet-figure .gender-ripple settle 前段最猛处）再出声
    const timer = window.setTimeout(() => {
      cancel = playWelcomeVoice(family);
    }, 300);
    return () => {
      window.clearTimeout(timer);
      cancel();
    };
  }, [family]);

  return null;
}
