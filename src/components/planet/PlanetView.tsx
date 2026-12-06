"use client";

import type { PlanetVisual } from "@/lib/emotion/types";
import { moodFamilyForHue } from "@/lib/emotion/moodFamily";
import { GenderRippleStars } from "@/components/mood/GenderRippleStars";
import type { CSSProperties } from "react";

export type PlanetTrace = {
  id: string;
  hue: number;
  label: string;
};

export function PlanetView({
  visual,
  traces = [],
  activeId,
  onSelect,
  figureSrc,
  figureLabel,
  figureRing,
  character,
}: {
  visual: PlanetVisual;
  traces?: PlanetTrace[];
  activeId?: string;
  onSelect?: (id: string) => void;
  figureSrc?: string;
  figureLabel?: string;
  figureRing?: string;
  character?: "boy" | "girl" | null;
}) {
  const fill = `hsl(${visual.hue} ${visual.chroma}% ${46 - visual.glow * 6}%)`;
  const glow = 0.35 + visual.glow * 0.55;
  const gid = `planet-${visual.hue}-${visual.weather}`;
  // 心情光圈三色系：蓝=忧伤 / 金=平稳 / 红=愤怒（跟随选中星球色相）
  const moodFamily = moodFamilyForHue(visual.hue);

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative h-72 w-72 md:h-80 md:w-80">
        <div
          className="planet-aura pointer-events-none absolute inset-[12%] rounded-full"
          style={{
            background: `radial-gradient(circle, ${fill} 0%, transparent 70%)`,
            opacity: glow,
          }}
        />
        <svg viewBox="0 0 240 240" className="absolute inset-0 size-full">
          <defs>
            <radialGradient id={`${gid}-core`} cx="36%" cy="30%">
              <stop offset="0%" stopColor="#fff" stopOpacity={0.7} />
              <stop offset="42%" stopColor={fill} />
              <stop offset="100%" stopColor={fill} stopOpacity={0.85} />
            </radialGradient>
            <filter id={`${gid}-glow`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="7" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <circle cx="120" cy="118" r="78" fill={fill} opacity={glow * 0.35} filter={`url(#${gid}-glow)`} />
          <circle cx="120" cy="118" r="58" fill={`url(#${gid}-core)`} />
          {visual.weather === "mist" && (
            <ellipse cx="120" cy="118" rx="70" ry="18" fill="#fff" opacity="0.16" />
          )}
          {visual.weather === "rain" &&
            [0, 1, 2, 3, 4].map((i) => (
              <line
                key={i}
                x1={90 + i * 14}
                y1="62"
                x2={82 + i * 14}
                y2="92"
                stroke="#cfe4ff"
                strokeWidth="2"
                opacity="0.45"
              />
            ))}
          {visual.weather === "aurora" && (
            <path
              d="M55 100 C 95 58, 140 142, 185 88"
              fill="none"
              stroke="#f0b7ff"
              strokeWidth="6"
              opacity="0.45"
            />
          )}
          {visual.weather === "eclipse" && (
            <circle cx="138" cy="106" r="50" fill="#0d0a16" opacity="0.55" />
          )}
        </svg>
        {/* 娃娃球（澄光/蓝漠/赤焰）：缩小悬浮在星球左上（伴月位），底部中央让给心情人物 */}
        {figureSrc && (
          <span
            className="orb-halo orb3d pointer-events-none absolute left-[8%] top-[2%] z-10 block h-[30%] aspect-[8/7]"
            style={figureRing ? ({ "--ring": figureRing } as CSSProperties) : undefined}
          >
            <span className="orb3d-precess orb3d-precess-dashed" aria-hidden>
              <span className="orb3d-ring orb3d-ring-a" aria-hidden />
              <span className="orb3d-ring orb3d-ring-b" aria-hidden />
              <span className="orb3d-ring orb3d-ring-c" aria-hidden />
            </span>
            <span className="orb3d-body">
              <img
                src={figureSrc}
                alt={figureLabel ?? ""}
                className="energy-orb h-full w-auto object-contain drop-shadow-[0_10px_20px_rgba(0,0,0,0.45)]"
              />
              <span
                className="orb-sheen"
                aria-hidden
                style={
                  {
                    maskImage: `url(${figureSrc})`,
                    WebkitMaskImage: `url(${figureSrc})`,
                    maskSize: "contain",
                    maskPosition: "center bottom",
                    maskRepeat: "no-repeat",
                  } as CSSProperties
                }
              />
            </span>
            <span className="orb-spark orb-spark-1" aria-hidden />
            <span className="orb-spark orb-spark-2" aria-hidden />
          </span>
        )}
        {/* 心情人物（星球页版性别页小人）：按用户性别单人常驻，站在星球底部中央；
            脚下科技涟漪光圈复用性别页 .gender-ripple 系统，颜色随选中星球
            三色系变化（.mood-blue/.mood-gold/.mood-red 作用域变量）。
            fx 层 key=family：切换星球重挂载 → 涟漪重播 settle 下沉定格；
            星星层不参与 remount（颜色走 CSS 变量，换色零 diff） */}
        {character && (
          <span
            aria-hidden
            className={`planet-figure pointer-events-none absolute bottom-0 left-1/2 z-10 block h-[55%] -translate-x-1/2 mood-${moodFamily} ${
              character === "boy" ? "pl-char-boy" : "pl-char-girl"
            }`}
          >
            <span
              className="gender-char"
              style={{
                backgroundImage: `url(${character === "boy" ? "/gender/boy-walk.webp?v=2" : "/gender/girl-walk.webp?v=2"})`,
              }}
            />
            <span className="gender-fx" aria-hidden key={moodFamily}>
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
            <GenderRippleStars />
            <span className="gender-feet-glow" aria-hidden />
          </span>
        )}
        {traces.slice(0, 8).map((trace, i) => {
          const angle = (i / Math.max(traces.length, 8)) * Math.PI * 2 - Math.PI / 2;
          const left = 50 + 38 * Math.cos(angle);
          const top = 53 + 15 * Math.sin(angle);
          const active = trace.id === activeId;
          return (
            <button
              key={trace.id}
              type="button"
              aria-label={trace.label}
              title={trace.label}
              onClick={() => onSelect?.(trace.id)}
              className={`absolute size-3 rounded-full -translate-x-1/2 -translate-y-1/2 shadow-[0_0_12px_currentColor] transition-transform ${active ? "scale-150 ring-2 ring-white/80" : "hover:scale-125"
                }`}
              style={{
                left: `${left}%`,
                top: `${top}%`,
                background: `hsl(${trace.hue} 80% 72%)`,
                color: `hsl(${trace.hue} 80% 72%)`,
              }}
            />
          );
        })}
      </div>
      <p className="text-xl font-medium tracking-wide text-on-surface">{visual.label}</p>
    </div>
  );
}
