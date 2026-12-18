"use client";

import type { CSSProperties } from "react";
import { useCoverGate } from "@/components/cover/CoverGate";
import { MoodOrb } from "@/components/doll/MoodOrb";
import { PlanetView } from "@/components/planet/PlanetView";
import { Starfield } from "@/components/planet/Starfield";
import { PlanetWelcomeVoice } from "@/components/planet/PlanetWelcomeVoice";
import BoyIdleVideo, { type BoyVideoState } from "@/components/planet/BoyIdleVideo";
import { GenderRippleStars } from "@/components/mood/GenderRippleStars";
import { listEmotions } from "@/lib/emotion/repository";
import { mapEmotion } from "@/lib/emotion/mapEmotion";
import { moodFamilyForHue } from "@/lib/emotion/moodFamily";
import type { EmotionRecord } from "@/lib/emotion/types";
import { companionById, getMoodCompanion } from "@/lib/mood/companion";
import { dollIdByFamily, getDollFamily, type DollFamily } from "@/lib/doll/dolls";
import {
  getMoodChargePreviewMs,
  getMoodChargeProgress,
} from "@/lib/doll/moodSelection";
import { useEffect, useState } from "react";

/* 入场标题（2026-12-08 用户「删掉伴语星球标题，替换为每个星球进入的文字」；
   2026-12-09 用户「标题正下方放对应心境能量球，取消下方小字（常态/忧伤/愤怒）」）：
   进入哪颗星球就显示它的名字 + 对应能量球；accent 色与娃娃 ring 色一致（见 dolls.ts） */
const ENTRY_NAME: Record<DollFamily, string> = {
  gold: "澄光",
  blue: "蓝漠",
  red: "赤焰",
};

/* 光环溅射星光（2026-12-08 参考 1初版.mp4「光环里面慢慢溅射出星星点点
   出现又慢慢消失」）：金点从环内生成向上溅射并渐隐、无限循环。
   2026-12-10 随人物集群一起从 PlanetView 迁入 .planet-stage 舞台层。
   模块级常量（切星球零 React diff）；负 delay 让进场即有散布中的粒子。
   颜色走 --ripple-core 心情三色系（CSS 内引用），不用 filter/clip-path
   （v27 性能红线，仅 transform+opacity） */
const SPARK_DUSTS: Array<{
  left: string;
  top: string;
  size: number;
  dx: string;
  dy: string;
  delay: string;
  dur: string;
}> = [
  { left: "18%", top: "78%", size: 5, dx: "-16px", dy: "-70px", delay: "-0.4s", dur: "4.4s" },
  { left: "27%", top: "86%", size: 4, dx: "-9px", dy: "-52px", delay: "-2.6s", dur: "5.2s" },
  { left: "35%", top: "74%", size: 6, dx: "-6px", dy: "-88px", delay: "-3.8s", dur: "4.1s" },
  { left: "43%", top: "82%", size: 4, dx: "4px", dy: "-46px", delay: "-1.7s", dur: "5.6s" },
  { left: "49%", top: "76%", size: 6, dx: "10px", dy: "-92px", delay: "-4.4s", dur: "4.3s" },
  { left: "56%", top: "84%", size: 3, dx: "7px", dy: "-58px", delay: "-0.9s", dur: "5.8s" },
  { left: "63%", top: "75%", size: 5, dx: "12px", dy: "-84px", delay: "-3.1s", dur: "4.7s" },
  { left: "70%", top: "87%", size: 4, dx: "16px", dy: "-50px", delay: "-5.1s", dur: "5.4s" },
  { left: "78%", top: "79%", size: 6, dx: "18px", dy: "-84px", delay: "-2.2s", dur: "4.2s" },
  { left: "84%", top: "88%", size: 3, dx: "9px", dy: "-44px", delay: "-1.1s", dur: "6s" },
  { left: "23%", top: "90%", size: 3, dx: "-12px", dy: "-38px", delay: "-3.4s", dur: "5.1s" },
  { left: "52%", top: "92%", size: 4, dx: "-4px", dy: "-42px", delay: "-4.8s", dur: "5.5s" },
  { left: "67%", top: "91%", size: 5, dx: "8px", dy: "-46px", delay: "-0.6s", dur: "4.9s" },
  { left: "90%", top: "82%", size: 4, dx: "14px", dy: "-60px", delay: "-2.9s", dur: "4.5s" },
];

/* 光束内星星粒子（2026-12-10 用户「光束里面再加一些星星粒子颗粒」）：
   沿光锥形状分布（顶部窄底部宽，|偏移|≤ 光锥该高度的半宽），从球往脚底
   缓缓流落 + 闪烁（仅 transform/opacity，v27 性能红线）；负 delay 进场即散布 */
const BEAM_DUSTS: Array<{
  left: number;
  top: number;
  size: number;
  dx: string;
  dy: string;
  delay: string;
  dur: string;
}> = [
  { left: 51, top: 6, size: 2, dx: "3px", dy: "80px", delay: "-0.8s", dur: "5.4s" },
  { left: 48, top: 10, size: 3, dx: "-4px", dy: "95px", delay: "-2.2s", dur: "6.1s" },
  { left: 53, top: 14, size: 2, dx: "5px", dy: "88px", delay: "-3.9s", dur: "5.2s" },
  { left: 46, top: 18, size: 2, dx: "-3px", dy: "84px", delay: "-1.5s", dur: "5.8s" },
  { left: 56, top: 24, size: 3, dx: "6px", dy: "100px", delay: "-4.7s", dur: "6.4s" },
  { left: 43, top: 28, size: 2, dx: "-6px", dy: "96px", delay: "-0.4s", dur: "5.6s" },
  { left: 60, top: 33, size: 3, dx: "8px", dy: "108px", delay: "-2.9s", dur: "6.8s" },
  { left: 38, top: 38, size: 2, dx: "-8px", dy: "104px", delay: "-5.1s", dur: "5.5s" },
  { left: 64, top: 44, size: 4, dx: "9px", dy: "116px", delay: "-1.1s", dur: "6.2s" },
  { left: 34, top: 50, size: 3, dx: "-9px", dy: "110px", delay: "-3.4s", dur: "5.9s" },
  { left: 68, top: 55, size: 2, dx: "10px", dy: "120px", delay: "-4.2s", dur: "6.6s" },
  { left: 30, top: 60, size: 3, dx: "-11px", dy: "118px", delay: "-0.6s", dur: "5.7s" },
  { left: 74, top: 66, size: 4, dx: "12px", dy: "126px", delay: "-2.6s", dur: "7.2s" },
  { left: 24, top: 70, size: 2, dx: "-12px", dy: "122px", delay: "-5.8s", dur: "6.0s" },
  { left: 78, top: 75, size: 3, dx: "13px", dy: "130px", delay: "-1.8s", dur: "6.9s" },
  { left: 20, top: 80, size: 2, dx: "-14px", dy: "128px", delay: "-3.1s", dur: "5.4s" },
  { left: 82, top: 84, size: 3, dx: "15px", dy: "134px", delay: "-4.9s", dur: "7.0s" },
  { left: 15, top: 88, size: 2, dx: "-16px", dy: "132px", delay: "-0.2s", dur: "6.3s" },
  { left: 87, top: 92, size: 3, dx: "17px", dy: "138px", delay: "-2.4s", dur: "6.5s" },
  { left: 25, top: 95, size: 2, dx: "-10px", dy: "136px", delay: "-4.4s", dur: "5.6s" },
  { left: 50, top: 8, size: 2, dx: "2px", dy: "78px", delay: "-5.5s", dur: "5.0s" },
  { left: 45, top: 12, size: 2, dx: "-5px", dy: "90px", delay: "-3.3s", dur: "6.3s" },
  { left: 55, top: 16, size: 2, dx: "4px", dy: "86px", delay: "-1.9s", dur: "5.3s" },
  { left: 41, top: 22, size: 3, dx: "-7px", dy: "98px", delay: "-4.1s", dur: "6.7s" },
  { left: 59, top: 27, size: 2, dx: "7px", dy: "102px", delay: "-0.9s", dur: "5.1s" },
  { left: 36, top: 31, size: 2, dx: "-9px", dy: "106px", delay: "-2.7s", dur: "6.2s" },
  { left: 62, top: 36, size: 3, dx: "10px", dy: "112px", delay: "-5.3s", dur: "5.8s" },
  { left: 32, top: 41, size: 2, dx: "-10px", dy: "114px", delay: "-1.4s", dur: "6.6s" },
  { left: 66, top: 47, size: 2, dx: "11px", dy: "118px", delay: "-3.7s", dur: "5.2s" },
  { left: 28, top: 53, size: 3, dx: "-12px", dy: "120px", delay: "-4.8s", dur: "7.1s" },
  { left: 71, top: 58, size: 2, dx: "13px", dy: "124px", delay: "-2.0s", dur: "5.9s" },
  { left: 26, top: 64, size: 2, dx: "-13px", dy: "126px", delay: "-0.7s", dur: "6.4s" },
  { left: 76, top: 71, size: 3, dx: "14px", dy: "128px", delay: "-3.6s", dur: "6.1s" },
  { left: 22, top: 77, size: 2, dx: "-15px", dy: "130px", delay: "-5.0s", dur: "5.5s" },
  { left: 80, top: 87, size: 2, dx: "16px", dy: "136px", delay: "-1.3s", dur: "6.8s" },
  { left: 18, top: 93, size: 2, dx: "-17px", dy: "134px", delay: "-2.8s", dur: "5.7s" },
];

export default function HomePage() {
  const { returnToCover } = useCoverGate();
  const [current, setCurrent] = useState<EmotionRecord | null>(null);
  const [history, setHistory] = useState<EmotionRecord[]>([]);
  // CoverGate 在完成选择后才挂载此页，首帧就使用选定的人物与星球。
  const [companionId] = useState(getMoodCompanion);
  const [family] = useState(getDollFamily);
  // 标题能量球蓄能进度（0~1）：自本轮选定起 24h 线性填满，30s 刷新推动填充。
  // 初始值直接计算（而非等 effect），避免进入星球页瞬间闪一下空心球
  const [charge, setCharge] = useState(() => getMoodChargeProgress());
  // 视频就绪后再启动舞台运镜，避免首帧和占位图错开。
  const [boyVideoState, setBoyVideoState] = useState<BoyVideoState>("idle");
  const [restingFamily, setRestingFamily] = useState<DollFamily | null>(null);

  useEffect(() => {
    const tickCharge = () => setCharge(getMoodChargeProgress());
    // 预览周期（60s 循环）时每秒刷新保证帧图跟手；正常节奏 30s 一次足够
    const chargeTickMs = getMoodChargePreviewMs() !== null ? 1_000 : 30_000;
    const chargeTimer = window.setInterval(tickCharge, chargeTickMs);
    return () => window.clearInterval(chargeTimer);
  }, []);

  useEffect(() => {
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
  const entryName = ENTRY_NAME[entryFamily];
  const character: "boy" | "girl" | null =
    companionId === "tender" ? "girl" : companionId ? "boy" : null;
  const standBg = character === "boy" ? "url(/videos/boy-stand.png)" : "url(/gender/girl.png)";
  const staticCharacter = character === "girl" || boyVideoState === "fallback";
  const ready = staticCharacter || boyVideoState === "video";
  const atRest = character === "boy" && restingFamily === entryFamily;

  const stageClass = `planet-stage ${character === "boy" ? "pl-boy-stage" : ""} ${ready && !atRest ? "pl-ready" : ""}`;

  return (
    <main className={`planet-scene planet-scene-mountain planet-bg-${entryFamily} relative isolate flex min-h-[calc(100dvh-4rem)] flex-col md:min-h-dvh`}>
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
      <div className={`${stageClass} planet-backdrop`}>
        <Starfield />
      </div>
      <div
        className={stageClass}
        onAnimationStart={(event) => {
          if (event.target === event.currentTarget && event.animationName === "planet-camera") {
            setRestingFamily(null);
          }
        }}
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget && event.animationName === "planet-camera") {
            setRestingFamily(entryFamily);
          }
        }}
      >
        {character && (
          <span
            aria-hidden
            key={`${character}-${entryFamily}`}
            className={`planet-figure pointer-events-none absolute left-1/2 z-10 block -translate-x-1/2 mood-${entryFamily} ${
              character === "boy" ? "pl-char-boy" : "pl-char-girl"
            }`}
          >
            {/* 脚下涟漪（2026-12-07 用户「光环应该在脚下面」）：垫在人物图层之下，
                环弧不扫过鞋面；feet-glow 接触阴影已按 2026-12-14 用户
                「脚下有点阴影 去掉」移除 */}
            <span className="gender-fx" aria-hidden key={entryFamily}>
              <span className="gender-ripple-dent" aria-hidden />
              <span className="gender-ripple">
                <i />
                <i />
                <i />
              </span>
              <span className="gender-ripple gender-ripple-reflection">
                <i />
                <i />
                <i />
              </span>
            </span>
            {staticCharacter && (
              <span aria-hidden className="planet-char-stand-rim">
                <span
                  className="planet-char-stand-rim-in"
                  style={{ backgroundImage: standBg }}
                />
              </span>
            )}
            {character === "boy" ? (
              <BoyIdleVideo
                src={`/videos/boy-idle-matte-${entryFamily}.webm?v=10`}
                restSrc={`/videos/boy-rest-${entryFamily}.webp?v=10`}
                atRest={atRest}
                fallbackSrc="/videos/boy-stand.png"
                onState={setBoyVideoState}
              />
            ) : (
              <span
                aria-hidden
                className="planet-char-stand"
                style={{
                  backgroundImage: standBg,
                }}
              />
            )}
            {staticCharacter && <span aria-hidden className="planet-char-rise" />}
            {ready && (
              <span aria-hidden className="planet-rim-stars">
                {RIM_STARS.map(([left, top], i) => (
                  <i
                    key={i}
                    style={{
                      left: `${left}%`,
                      top: `${top}%`,
                      animationDelay: `-${i * 0.73}s`,
                      animationDuration: `${2.4 + (i % 4) * 0.4}s`,
                    }}
                  />
                ))}
              </span>
            )}
            {/* 光环溅射星光：金点从环内生成上浮渐隐、循环（参考 1初版.mp4） */}
            <span aria-hidden className="planet-spark-dust">
              {SPARK_DUSTS.map((s, i) => (
                <span
                  key={i}
                  className="planet-spark-dot"
                  style={
                    {
                      left: s.left,
                      top: s.top,
                      width: s.size,
                      height: s.size,
                      "--dx": s.dx,
                      "--dy": s.dy,
                      animationDelay: s.delay,
                      animationDuration: s.dur,
                    } as CSSProperties
                  }
                />
              ))}
            </span>
            {/* 星光粒子保持人物之上（性别页 v25 用户定版：环绕脚、人物之上） */}
            <GenderRippleStars />
          </span>
        )}
      </div>
      <div className="planet-content relative mx-auto flex w-full max-w-lg flex-1 flex-col gap-5 px-5 pb-28 pt-6 md:pb-10">
        <header className="planet-entry-head text-center">
          <h1 className={`planet-entry-title mood-${entryFamily}`}>
            <span className="planet-entry-name">{entryName}</span>
            {/* 标题正下方：对应心境能量球（24h 动态蓄能，随时间慢慢填满） */}
            <span className="planet-orb-anchor">
              <MoodOrb id={dollIdByFamily(entryFamily)} className="h-16 w-16 md:h-20 md:w-20" charge={charge} />
              <span className={`planet-orb-beam mood-${entryFamily}`} aria-hidden>
              {/* 光雾里的星星粒子：沿薄雾流落闪烁（样式见 .planet-beam-dot） */}
              {BEAM_DUSTS.map((s, i) => (
                <span
                  key={i}
                  className="planet-beam-dot"
                  style={
                    {
                      left: `${s.left}%`,
                      top: `${s.top}%`,
                      width: s.size,
                      height: s.size,
                      "--dx": s.dx,
                      "--dy": s.dy,
                      animationDelay: s.delay,
                      animationDuration: s.dur,
                    } as CSSProperties
                  }
                />
              ))}
              </span>
            </span>
          </h1>
        </header>
        <PlanetView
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

// 相对人物框定位，让微光停留在发梢、肩线、指尖和裤脚附近。
const RIM_STARS = [
  [46, 5], [63, 10], [31, 21], [78, 24], [25, 35], [85, 41],
  [29, 51], [76, 55], [37, 62], [69, 68], [51, 75], [39, 81],
  [65, 87], [34, 95], [69, 97],
];
