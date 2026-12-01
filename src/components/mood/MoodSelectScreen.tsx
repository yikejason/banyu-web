"use client";

import { MOOD_COMPANIONS, type MoodCompanionId } from "@/lib/mood/companion";
import { useState, type CSSProperties } from "react";

/** 确定性伪随机（固定种子）：粒子布局每次渲染一致，不闪跳 */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Dust = {
  x: number;
  y: number;
  s: number;
  delay: number;
  dur: number;
  bright?: boolean;
};

/** 环绕轨道曲线（三次贝塞尔，百分比坐标）：从「命」左下尾迹起，弯过标题上方，沿右侧向下延伸 */
const ARC_PATH = {
  p0: { x: 2, y: 62 },
  c1: { x: 22, y: -18 },
  c2: { x: 78, y: -50 },
  p3: { x: 106, y: 42 },
};
function cubicAt(t: number) {
  const u = 1 - t;
  const { p0, c1, c2, p3 } = ARC_PATH;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p3.y,
  };
}

/** 标题金粉颗粒分布（百分比坐标，相对标题盒）：
    1) 环绕轨道星尘带 70 颗——流光渐变线，头尾渐隐；2) 字面零星 20 颗；3) 沿轨道 5 颗亮四角星 */
const TITLE_DUST: Dust[] = (() => {
  const rnd = mulberry32(20261126);
  const list: Dust[] = [];
  const r2 = (v: number) => Math.round(v * 10) / 10;
  for (let i = 0; i < 70; i++) {
    const t = i / 69;
    const p = cubicAt(t);
    const fade = 0.35 + 0.65 * Math.sin(t * Math.PI); // 头尾渐隐、中段最亮（渐变线）
    list.push({
      x: r2(p.x + (rnd() - 0.5) * 3),
      y: r2(p.y + (rnd() + rnd() + rnd() - 1.5) * 6),
      s: r2((rnd() < 0.14 ? 3.4 : 1.5 + rnd() * 1.7) * (0.7 + 0.3 * fade)),
      delay: r2(rnd() * 4),
      dur: r2(2.4 + rnd() * 2.8),
      bright: t < 0.1 && rnd() < 0.5,
    });
  }
  for (let i = 0; i < 20; i++) {
    list.push({
      x: r2(4 + rnd() * 92),
      y: r2(18 + rnd() * 62),
      s: r2(1.2 + rnd() * 1.6),
      delay: r2(rnd() * 4),
      dur: r2(2.6 + rnd() * 2.4),
    });
  }
  // 亮四角星锚点：直接取轨道曲线上 5 个位置（环绕感的关键亮点）
  for (const t of [0.06, 0.3, 0.55, 0.78, 0.96]) {
    const p = cubicAt(t);
    list.push({ x: r2(p.x), y: r2(p.y), s: 5, delay: r2(rnd() * 3), dur: 3.6, bright: true });
  }
  return list;
})();

/** 绕人物盘旋上升的星光粒子（男青蓝 / 女紫，固定种子不闪跳）：
    两股反向螺旋带（相位沿路径均匀排开=连成虚线螺旋流）+ 少量自由粒；
    细碎星光带淡淡弥散辉光，缓慢盘旋、向上飘逸 */
type Star = {
  r: number; // 螺旋半径 px
  dir: 1 | -1; // 盘旋方向
  rise: number; // 一个周期上升高度 px
  sz: number; // 尺寸 px
  dur: number; // 一个螺旋周期 s
  delay: number; // 相位（负值=起步即在途中，粒子连成流）
  peak: number; // 峰值透明度
};

function makeStars(seed: number): Star[] {
  const rnd = mulberry32(seed);
  const list: Star[] = [];
  // 三股正反交替螺旋带（半径逐层外扩），相位沿路径均匀排开=连成浓密虚线
  // 螺旋流；半径抖动 ±13px=带厚；细碎微尘为主 + 12% 亮星点睛
  // （用户「根本不行 要像图片上这么多 这么密集」→ 高密度版 ~180 颗/人）
  const streams = [
    { base: 26, dir: 1 as 1 | -1, dur: 8, rise: 110, count: 65 },
    { base: 48, dir: -1 as 1 | -1, dur: 10.5, rise: 140, count: 65 },
    { base: 74, dir: 1 as 1 | -1, dur: 13, rise: 175, count: 45 },
  ];
  for (const s of streams) {
    for (let i = 0; i < s.count; i++) {
      const bright = rnd() < 0.12;
      list.push({
        r: s.base + (rnd() - 0.5) * 26,
        dir: s.dir,
        rise: s.rise + (rnd() - 0.5) * 34,
        sz: bright ? 3.2 + rnd() * 1.4 : 1.2 + rnd() * 1.6,
        dur: s.dur * (0.9 + rnd() * 0.2),
        delay: -((i / s.count) * s.dur + rnd() * 2),
        peak: (bright ? 0.9 : 0.6) + rnd() * 0.25,
      });
    }
  }
  // 自由微尘 50 颗：半径/周期更自由，填满空隙补自然感
  for (let i = 0; i < 50; i++) {
    list.push({
      r: 12 + rnd() * 85,
      dir: rnd() < 0.5 ? 1 : -1,
      rise: 90 + rnd() * 100,
      sz: 1 + rnd() * 1.6,
      dur: 9 + rnd() * 7,
      delay: -rnd() * 14,
      peak: 0.55 + rnd() * 0.3,
    });
  }
  return list;
}
const BOY_STARS = makeStars(20261201);
const GIRL_STARS = makeStars(20261202);

/** 星旋雾带：大量细碎星点烘进 box-shadow 点阵（一次绘制极廉价，配 transform
    动画=整片缓慢摆动/扩缩），下宽上窄锥形分布绕人物成旋臂 */
type Swirl = { core: string; glow: string };
function makeSwirl(seed: number): Swirl {
  const rnd = mulberry32(seed);
  let core = "";
  let glow = "";
  for (let i = 0; i < 380; i++) {
    const ang = rnd() * Math.PI * 2;
    const rx = 20 + rnd() * 66;
    const t = rnd(); // 高度 0(脚)→1(头)，t² 偏向低位=星尘绕身、上疏下密
    const y = -(18 + t * t * 265) + (rnd() - 0.5) * 16;
    const x = Math.cos(ang) * rx * (0.5 + 0.5 * (1 - t)) + (rnd() - 0.5) * 10;
    const a = 0.3 + rnd() * 0.45;
    core += `${i ? "," : ""}${x.toFixed(1)}px ${y.toFixed(1)}px 0 rgba(var(--star-c), ${a.toFixed(2)})`;
  }
  for (let i = 0; i < 110; i++) {
    const ang = rnd() * Math.PI * 2;
    const rx = 26 + rnd() * 70;
    const t = rnd();
    const y = -(24 + t * t * 275) + (rnd() - 0.5) * 22;
    const x = Math.cos(ang) * rx * (0.5 + 0.5 * (1 - t));
    glow += `${i ? "," : ""}${x.toFixed(1)}px ${y.toFixed(1)}px 2px 1px rgba(var(--star-c), ${(0.12 + rnd() * 0.18).toFixed(2)})`;
  }
  return { core, glow };
}
const BOY_SWIRL = makeSwirl(20261211);
const GIRL_SWIRL = makeSwirl(20261212);

/** 两人中间的蓝紫交汇星尘（命运相遇、羁绊相连）：少量、缓慢上升轻摆 */
const STAR_LINK = (() => {
  const rnd = mulberry32(20261203);
  const list: {
    x: number;
    sz: number;
    dur: number;
    delay: number;
    sway: number;
    rise: number;
  }[] = [];
  for (let i = 0; i < 20; i++) {
    list.push({
      x: 14 + rnd() * 72,
      sz: 1.4 + rnd() * 2,
      dur: 7 + rnd() * 5,
      delay: -rnd() * 9,
      sway: (rnd() < 0.5 ? -1 : 1) * (4 + rnd() * 9),
      rise: 150 + rnd() * 70,
    });
  }
  return list;
})();

export function MoodSelectScreen({
  onConfirm,
}: {
  onConfirm: (id: MoodCompanionId) => void;
}) {
  const [selected, setSelected] = useState<MoodCompanionId | null>(null);

  const pick = (id: MoodCompanionId) => setSelected(id);

  return (
    <main className={`gender-scene ${selected ? "has-pick" : ""}`}>
      {/* 标题：AI 艺术字（透明通道版）+ 金粉颗粒感：字面颗粒噪点 + 弧线星尘带（流光渐变线）+ 淡金流光 */}
      <h1 className="gender-title">
        <img src="/gender/title-mingyun-v3.webp" alt="命运让我们相遇" />
        {/* 流光渐变线：金色弧线（SVG 二次贝塞尔，与星尘带同曲线），头尾渐隐 */}
        <svg
          className="gender-title-arc"
          viewBox="0 0 343 108"
          preserveAspectRatio="none"
          aria-hidden
        >
          <defs>
            <linearGradient id="genderArcGold" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0.12" stopColor="#b892ff" stopOpacity="0" />
              <stop offset="0.42" stopColor="#d9c5ff" stopOpacity="0.6" />
              <stop offset="0.72" stopColor="#f2ecff" stopOpacity="0.45" />
              <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
            </linearGradient>
            <filter id="genderArcBlur" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="0.7" />
            </filter>
          </defs>
          <path
            d="M 2 62 C 22 -18 78 -50 106 42"
            fill="none"
            stroke="url(#genderArcGold)"
            strokeWidth="1.5"
            filter="url(#genderArcBlur)"
          />
        </svg>
        <span className="gender-title-grain" aria-hidden />
        <span className="gender-title-sweep" aria-hidden />
        <span className="gender-title-dust" aria-hidden>
          {TITLE_DUST.map((d, i) => (
            <i
              key={i}
              style={{
                left: `${d.x}%`,
                top: `${d.y}%`,
                width: `${d.s}px`,
                height: `${d.s}px`,
                animationDelay: `${d.delay}s`,
                animationDuration: `${d.dur}s`,
              }}
              data-bright={d.bright ? "" : undefined}
            />
          ))}
        </span>
      </h1>

      {/* 两人中间的蓝紫交汇星尘：命运相遇、羁绊相连（少量、缓慢上升轻摆） */}
      <span className="gender-star-link" aria-hidden>
        {STAR_LINK.map((p, i) => (
          <i
            key={i}
            style={
              {
                left: `${Math.round(p.x)}%`,
                '--sz': `${p.sz.toFixed(1)}px`,
                '--sway': `${Math.round(p.sway)}px`,
                '--rise': `${Math.round(p.rise)}px`,
                animationDuration: `${p.dur.toFixed(1)}s`,
                animationDelay: `${p.delay.toFixed(1)}s`,
              } as CSSProperties
            }
          />
        ))}
      </span>

      {/* 两个 selectable 人物：整人可点，站在这颗星球上 */}
      {MOOD_COMPANIONS.map((companion) => {
        const active = selected === companion.id;
        const isBoy = companion.id === "warm";
        return (
          <button
            key={companion.id}
            type="button"
            aria-label={isBoy ? "男生" : "女生"}
            aria-pressed={active}
            onClick={() => pick(companion.id)}
            className={`gender-char-btn ${isBoy ? "gender-char-boy" : "gender-char-girl"} ${active ? "is-on" : ""}`}
          >
            {/* 身后呼吸光晕（人物底下） */}
            <span className="gender-aura" aria-hidden />
            {/* 走路序列帧精灵图：一个完整步态周期正向循环（男生 14 帧/1.17s，女生 17 帧/1.42s），
                选中播放/未选静止在第 0 帧 */}
            <span
              className="gender-char"
              style={{
                backgroundImage: `url(${isBoy ? "/gender/boy-walk.webp?v=2" : "/gender/girl-walk.webp?v=2"})`,
              }}
            />
            {/* 环绕人物缓缓上升的光尘 */}
            <span className="gender-motes" aria-hidden>
              <i /><i /><i /><i /><i /><i /><i /><i /><i />
            </span>
            {/* 星旋雾带：大量细碎星点组成的旋臂（点阵一次绘制，整层缓慢摆动+
                扩缩呼吸），垫在人物身后=星绕身的纵深 */}
            <span
              className="gender-swirl"
              aria-hidden
              style={
                {
                  '--swirl-core': isBoy ? BOY_SWIRL.core : GIRL_SWIRL.core,
                  '--swirl-glow': isBoy ? BOY_SWIRL.glow : GIRL_SWIRL.glow,
                } as CSSProperties
              }
            />
            {/* 环绕星尘：细碎星光绕人物缓慢盘旋、向上飘逸（男青蓝/女紫），
                淡淡弥散辉光无硬边；飘在人物前面=细粒掠过身前更有环绕感 */}
            <span className="gender-star-orbit" aria-hidden>
              {(isBoy ? BOY_STARS : GIRL_STARS).map((p, i) => (
                <i
                  key={i}
                  style={
                    {
                      width: `${p.sz.toFixed(1)}px`,
                      height: `${p.sz.toFixed(1)}px`,
                      '--r': `${Math.round(p.r)}px`,
                      '--rise': `${Math.round(p.rise)}px`,
                      '--dir': p.dir,
                      '--peak': p.peak,
                      animationDuration: `${p.dur.toFixed(2)}s`,
                      animationDelay: `${p.delay.toFixed(2)}s`,
                    } as CSSProperties
                  }
                />
              ))}
            </span>
            {/* 脚下深色接触阴影：重量感、贴地不飘 */}
            <span className="gender-feet-glow" aria-hidden />
          </button>
        );
      })}

      <button
        type="button"
        className="gender-confirm"
        disabled={!selected}
        onClick={() => {
          if (selected) onConfirm(selected);
        }}
      >
        确认选择
      </button>
    </main>
  );
}
