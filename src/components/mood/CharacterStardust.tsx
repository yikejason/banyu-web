"use client";

import { useEffect, useRef } from "react";

type Variant = "boy" | "girl";

/* 每性别配色：芯=近白亮色、弥散=本体霓虹色（男冰青蓝 / 女亮粉紫） */
const PALETTE: Record<Variant, { core: string; mid: string }> = {
  boy: { core: "210,248,255", mid: "96,210,255" },
  girl: { core: "255,214,255", mid: "238,132,255" },
};

/** 确定性伪随机：布局每次挂载一致，不闪跳 */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Pt = { x: number; y: number };

/** S 曲线（三次贝塞尔，画布比例坐标，0.5=人物中线，1≈鞋底线略下）：
    从脚边地表起 → 沿裙摆向左前 → 绕到右侧向上 → 收到肩高并向中线回勾 */
function curvePoint(t: number, side: number): Pt {
  const p0 = { x: -0.2, y: 0.9 };
  const c1 = { x: 0.1, y: 0.97 };
  const c2 = { x: 0.24, y: 0.62 };
  const p1 = { x: 0.2, y: 0.3 };
  const u = 1 - t;
  const x =
    u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p1.x;
  const y =
    u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p1.y;
  return { x: 0.5 + x * side, y };
}

type Particle = {
  t: number; // 沿 S 带的参数 0-1（粒子在带上的位置）
  dt: number; // 沿带流动速度（参数/秒，缓慢飘逸）
  off: number; // 垂直于带的散布偏移 px
  sz: number; // 光点半径 px（draw 时 ×5=含弥散辉光）
  bright: boolean; // 亮星（更大更白，点睛）
  a: number; // 基础透明度
  tw: number; // 闪烁速度
  ph: number; // 闪烁相位
  swA: number; // 左右漂移幅度 px
  swW: number; // 漂移角速度 rad/s
  phS: number; // 漂移相位
  rise: number; // 上飘周期的行程 px（仅前层用）
};

/** 生成一层粒子：沿 S 带按相位均匀排布（连成连续流）+ 垂直散布；
    地表段（t<0.3，脚边）加密成脚边光簇 */
function makeBand(
  seed: number,
  count: number,
  rMin: number,
  rMax: number,
  aMin: number,
  aMax: number,
): Particle[] {
  const rnd = mulberry32(seed);
  const list: Particle[] = [];
  for (let i = 0; i < count; i++) {
    const t = (i / count + (rnd() - 0.5) * 0.02 + 1) % 1;
    list.push({
      t,
      dt: 0.006 + rnd() * 0.014,
      off: (rnd() - 0.5) * (t < 0.3 ? 14 : 20),
      sz: rnd() < 0.14 ? 2.6 + rnd() * 1.6 : 1.1 + rnd() * 1.5,
      bright: rnd() < 0.1,
      a: aMin + rnd() * (aMax - aMin),
      tw: 0.7 + rnd() * 1.6,
      ph: rnd() * Math.PI * 2,
      swA: 1.5 + rnd() * 4.5,
      swW: 0.25 + rnd() * 0.55,
      phS: rnd() * Math.PI * 2,
      rise: rnd() * 30,
    });
  }
  return list;
}

/** 预渲染弥散辉光精灵：一次绘制，逐粒 drawImage（数百粒也只一次渐变构建） */
function makeSprite(mid: string): HTMLCanvasElement {
  const s = document.createElement("canvas");
  s.width = 48;
  s.height = 48;
  const c = s.getContext("2d")!;
  const g = c.createRadialGradient(24, 24, 0, 24, 24, 24);
  g.addColorStop(0, "rgba(255,255,255,0.95)");
  g.addColorStop(0.3, `rgba(${mid},0.6)`);
  g.addColorStop(1, `rgba(${mid},0)`);
  c.fillStyle = g;
  c.fillRect(0, 0, 48, 48);
  return s;
}

function smoothstep(e0: number, e1: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * 细碎星尘粒子光效（双层 Canvas，仅选中人物挂载）：
 * - 粒子沿一条贴身 S 曲线带分布与缓慢流动（沿带飘逸 + 垂直微散布 + 闪烁），
 *   地表段加密成脚边光簇；「被光线压下去」的雾感由 ground-glow 负责
 * - back 层（z 0）：微尘偏小偏暗，垫出纵深；front 层（z 2 + screen 混合）：
 *   更亮更实，叠在裙摆与地表上
 * - 按画面中线软折叠：越过中线的一侧透明度渐隐，男女光效互不串台
 * - 颜色随 variant：男=青蓝、女=亮粉紫（都读作发光的白）
 */
export function CharacterStardust({ variant }: { variant: "boy" | "girl" }) {
  const backRef = useRef<HTMLCanvasElement | null>(null);
  const frontRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const back = backRef.current;
    const front = frontRef.current;
    if (!back || !front) return;

    const pal = PALETTE[variant];
    const sprite = makeSprite(pal.mid);
    const spriteCore = makeSprite(pal.core);

    /* 背层：微尘为主（小、暗、密）；前层：少量大而亮的掠过粒 */
    const backPs = makeBand(20261211, 150, 0.8, 1.9, 0.3, 0.62);
    const frontPs = makeBand(20261212, 130, 1.2, 2.6, 0.55, 0.95);

    const side = variant === "boy" ? 1 : -1; // 越过中线的溢出方向
    let foldD = 9999; // 画布中心到画面中线的距离 px（动态测量）
    let raf = 0;
    let frame = 0;

    const fit = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      for (const cv of [back, front]) {
        const rect = cv.getBoundingClientRect();
        cv.width = Math.max(1, Math.round(rect.width * dpr));
        cv.height = Math.max(1, Math.round(rect.height * dpr));
        const ctx = cv.getContext("2d")!;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    const measure = () => {
      const btn = back.closest("button");
      if (!btn || !back) return;
      const cr = back.getBoundingClientRect();
      if (!cr.width) return;
      const center = cr.left + cr.width / 2;
      const mid = window.innerWidth / 2;
      foldD = Math.abs(mid - center); // 折叠线距画布中心的距离
    };

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    fit();
    measure();

    const onResize = () => {
      fit();
      measure();
    };
    window.addEventListener("resize", onResize);

    const tick = (now: number) => {
      const t = now / 1000;
      frame++;

      const bc = back.getContext("2d")!;
      const fc = front.getContext("2d")!;
      bc.clearRect(0, 0, back.width, back.height);
      fc.clearRect(0, 0, front.width, front.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2) || 1;
      const w = back.width / dpr;
      const h = back.height / dpr;
      if (frame % 90 === 0) measure();

      const draw = (
        ctx: CanvasRenderingContext2D,
        ps: Particle[],
        dim: number,
      ) => {
        for (const p of ps) {
          const tt = (p.t + t * p.dt) % 1;
          const pt = curvePoint(tt, side);
          const sw = Math.sin(t * p.swW + p.phS) * p.swA;
          const x = pt.x * w + sw + p.off * 0.4;
          const y = pt.y * h + p.off * 0.6 - p.rise;
          const twk = 0.62 + 0.38 * Math.sin(t * p.tw + p.ph);
          // 中线软折叠：越过分界的一侧渐隐，男女光效互不串台
          const dist = side * (x - w / 2); // 超过折叠线的伸出量
          const over = Math.max(0, dist - (foldD - 60));
          const fold = 1 - Math.min(1, over / 60);
          const a = p.a * twk * dim * fold;
          if (a <= 0.02) continue;
          const rr = p.sz * 5;
          const spr = p.bright ? spriteCore : sprite; // 亮星用白芯精灵
          ctx.globalAlpha = Math.min(1, a);
          ctx.drawImage(spr, x - rr, y - rr, rr * 2, rr * 2);
        }
        ctx.globalAlpha = 1;
      };

      draw(bc, backPs, 0.85);
      draw(fc, frontPs, 1);

      if (!reduced) raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, [variant]);

  return (
    <>
      <canvas ref={backRef} className="gender-stardust gender-stardust-back" aria-hidden />
      <canvas ref={frontRef} className="gender-stardust gender-stardust-front" aria-hidden />
    </>
  );
}
