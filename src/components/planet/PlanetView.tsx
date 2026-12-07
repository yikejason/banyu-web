"use client";

import type { PlanetVisual } from "@/lib/emotion/types";
import { moodFamilyForHue } from "@/lib/emotion/moodFamily";
import { GenderRippleStars } from "@/components/mood/GenderRippleStars";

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
  character,
}: {
  visual: PlanetVisual;
  traces?: PlanetTrace[];
  activeId?: string;
  onSelect?: (id: string) => void;
  character?: "boy" | "girl" | null;
}) {
  const fill = `hsl(${visual.hue} ${visual.chroma}% ${46 - visual.glow * 6}%)`;
  const glow = 0.35 + visual.glow * 0.55;
  const gid = `planet-${visual.hue}-${visual.weather}`;
  // 心情光圈三色系：蓝=忧伤 / 金=平稳 / 红=愤怒（跟随选中星球色相）
  const moodFamily = moodFamilyForHue(visual.hue);

  return (
    /* flex 拉伸链取高度（h-full 百分比在 min-h 派生高度链上会解析失败）；
       根容器铺满标题以下的剩余空间，人物放大到接近占满下半部分 */
    <div className="relative flex min-h-0 w-full flex-1 flex-col items-center gap-4">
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
        {/* 娃娃球（能量球）已移除（2026-12-07 用户要求）：无论从娃娃选择还是
            男女选择进入，星球页不再渲染能量球及其旋转环 */}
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
      {/* 心情人物（2026-12-07 参考视频改版）：放大到接近占满下半部分、静止站立
          （男生=视频抠图 boy-stand.png，女生=girl.png），带轻微左右偏移呼吸感；
          脚下涟漪复用性别页 .gender-ripple 系统，颜色随情绪三色系变化
          （.mood-blue/.mood-gold/.mood-red），fx key=family 切星球重播 settle */}
      {character && (
        <span
          aria-hidden
          className={`planet-figure pointer-events-none absolute bottom-0 left-1/2 z-10 block h-[90%] -translate-x-1/2 mood-${moodFamily} ${
            character === "boy" ? "pl-char-boy" : "pl-char-girl"
          }`}
        >
          {/* 轮廓光层（2026-12-07）：同形剪影置于人物身后，小半径 drop-shadow
              只贴轮廓不填两腿间隙；金+白双色，透明度闪烁（像星光呼吸）。
              背景与人物同用走路序列帧，逐帧同步跟随 */}
          <span
            aria-hidden
            className="planet-char-rim"
            style={{
              backgroundImage: `url(${character === "boy" ? "/gender/boy-walk.webp?v=2" : "/gender/girl-walk.webp?v=2"})`,
            }}
          />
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
      {/* 情绪文字（暖光等）已去掉（2026-12-07 用户要求） */}
    </div>
  );
}
