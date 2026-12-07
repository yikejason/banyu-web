"use client";

import type { CSSProperties } from "react";
import type { PlanetVisual } from "@/lib/emotion/types";
import { moodFamilyForHue } from "@/lib/emotion/moodFamily";
import { GenderRippleStars } from "@/components/mood/GenderRippleStars";

export type PlanetTrace = {
  id: string;
  hue: number;
  label: string;
};

/* 光环溅射星光（2026-12-08 参考 1初版.mp4「光环里面慢慢溅射出星星点点
   出现又慢慢消失」）：金点从环内生成向上溅射并渐隐、无限循环。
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
  { left: "63%", top: "75%", size: 5, dx: "12px", dy: "-76px", delay: "-3.1s", dur: "4.7s" },
  { left: "70%", top: "87%", size: 4, dx: "16px", dy: "-50px", delay: "-5.1s", dur: "5.4s" },
  { left: "78%", top: "79%", size: 6, dx: "18px", dy: "-84px", delay: "-2.2s", dur: "4.2s" },
  { left: "84%", top: "88%", size: 3, dx: "9px", dy: "-44px", delay: "-1.1s", dur: "6s" },
  { left: "23%", top: "90%", size: 3, dx: "-12px", dy: "-38px", delay: "-3.4s", dur: "5.1s" },
  { left: "52%", top: "92%", size: 4, dx: "-4px", dy: "-42px", delay: "-4.8s", dur: "5.5s" },
  { left: "67%", top: "91%", size: 5, dx: "8px", dy: "-46px", delay: "-0.6s", dur: "4.9s" },
  { left: "90%", top: "82%", size: 4, dx: "14px", dy: "-60px", delay: "-2.9s", dur: "4.5s" },
];

export function PlanetView({
  visual,
  family,
  traces = [],
  activeId,
  onSelect,
  character,
}: {
  visual: PlanetVisual;
  /* 所选星球的三色系（澄光=gold/蓝漠=blue/赤焰=red）：脚下光环与身上
     能量轮廓（填充/光带/描边/溅射星光）都按它走；未选择时回退 hue 推断 */
  family?: "gold" | "blue" | "red" | null;
  traces?: PlanetTrace[];
  activeId?: string;
  onSelect?: (id: string) => void;
  character?: "boy" | "girl" | null;
}) {
  const fill = `hsl(${visual.hue} ${visual.chroma}% ${46 - visual.glow * 6}%)`;
  const glow = 0.35 + visual.glow * 0.55;
  const gid = `planet-${visual.hue}-${visual.weather}`;
  // 三色系优先取所选星球；没选过（老用户/直接进）才按情绪 hue 推断
  const moodFamily = family ?? moodFamilyForHue(visual.hue);
  // 站立原图（2026-12-08 用户「回退到这个时候」定版；视频重抠的
  // boy-stand2~7 均被否——透视缩脚/质感差，别再主动换）
  const standBg = `url(${character === "boy" ? "/gender/boy.png" : "/gender/girl.png"})`;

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
      {/* 心情人物（2026-12-08 用户「人物先不要移动 固定住」定版）：放大到接近
          占满下半部分、完全静止站立（boy.png/girl.png 原图，无踏步/摇曳/落地）；
          进场唯一动画 = 淡黄填充光从下往上充满整个轮廓（.planet-char-rise）；
          脚下涟漪复用性别页 .gender-ripple 系统，颜色随情绪三色系变化
          （.mood-blue/.mood-gold/.mood-red），fx key=family 切星球重播 settle */}
      {character && (
        <span
          aria-hidden
          className={`planet-figure pointer-events-none absolute bottom-0 left-1/2 z-10 block h-[90%] -translate-x-1/2 mood-${moodFamily} ${
            character === "boy" ? "pl-char-boy" : "pl-char-girl"
          }`}
        >
          {/* 脚下涟漪（2026-12-07 用户「光环应该在脚下面」）：垫在人物图层之下，
              环弧不扫过鞋面；feet-glow 接触阴影同样垫底 */}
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
          <span className="gender-feet-glow" aria-hidden />
          {/* 站立原图轮廓光层：原图剪影 + 金色描边闪烁（wrapper/inner 双层） */}
          <span aria-hidden className="planet-char-stand-rim">
            <span
              aria-hidden
              className="planet-char-stand-rim-in"
              style={{
                backgroundImage: standBg,
              }}
            />
          </span>
          {/* 淡黄填充光 + 流动光带（2026-12-08 用户「淡黄色 很浅的黄色慢慢从
              下面升到上面 充满人的整个轮廓」+「轮廓光自下而上慢慢升起」+
              「流动的光效强烈一点」）：以站立剪影为 mask（见 globals.css），
              clip-path 自底部向上擦除 + 亮黄光带沿轮廓上扫；人物完全静止 */}
          <span aria-hidden className="planet-char-rise" />
          <span aria-hidden className="planet-char-rise-edge" />
          {/* 站立原图层：完全静止（无踏步/摇曳/落地，2026-12-08 用户「人物先不要移动 固定住」） */}
          <span
            aria-hidden
            className="planet-char-stand"
            style={{
              backgroundImage: standBg,
            }}
          />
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
      {/* 情绪文字（暖光等）已去掉（2026-12-07 用户要求） */}
    </div>
  );
}
