/**
 * 把参考海报那种「星尘粒子光晕」烘焙成走路精灵图的**体外的光环层**（不含人物本体）：
 * - 柔光层：白热亮芯贴边 → 主色 → 过渡 → 宽软晕
 * - 粒子层：沿每帧轮廓采样微星尘（大而轻的柔晕 + 极弱暖芯），加性叠出密度感
 * - 体外裁切：光环 alpha 乘以「1 - 实体度」，只留在身体外侧，轻微吻边不糊脸
 * - 每个角色 × 金/蓝/红三色系各烘一组：星球页按选中星球的家族切换光晕
 * 逐帧生成所以走路时光跟着走；光锚定在人物画布内，缩放/换设备永不错位。
 *
 * 用法：node scripts/bake-glow.mjs [boy|girl]
 * 输出：public/gender/{boy,girl}-walk-glow-{gold,blue,red}.webp
 */
import sharp from "sharp";

const FW = 340;
const FH = 710;

// 金/蓝/红三色系与星球页 .mood-gold/.mood-blue/.mood-red 脚下涟漪同族：
// rim 白热亮芯 → primary 主色 → wide 宽晕过渡 → deep 深色造层次
const FAMILIES = {
  gold: {
    rim: [255, 246, 228],
    primary: [255, 208, 112],
    wide: [255, 224, 158],
    deep: [232, 160, 64],
  },
  blue: {
    rim: [240, 253, 255],
    primary: [54, 232, 255],
    wide: [122, 200, 255],
    deep: [58, 132, 255],
  },
  red: {
    rim: [255, 240, 242],
    primary: [255, 92, 122],
    wide: [255, 140, 150],
    deep: [224, 64, 96],
  },
};

const VARIANTS = [
  {
    name: "boy-gold",
    gender: "boy",
    family: "gold",
    src: "public/gender/boy-walk.webp",
    frames: 14,
    ...FAMILIES.gold,
    particles: 1500,
    seed: 20261204,
  },
  {
    name: "boy-blue",
    gender: "boy",
    family: "blue",
    src: "public/gender/boy-walk.webp",
    frames: 14,
    ...FAMILIES.blue,
    particles: 1500,
    seed: 20261214,
  },
  {
    name: "boy-red",
    gender: "boy",
    family: "red",
    src: "public/gender/boy-walk.webp",
    frames: 14,
    ...FAMILIES.red,
    particles: 1500,
    seed: 20261224,
  },
  {
    name: "girl-gold",
    gender: "girl",
    family: "gold",
    src: "public/gender/girl-walk.webp",
    frames: 17,
    ...FAMILIES.gold,
    particles: 1500,
    seed: 20261205,
  },
  {
    name: "girl-blue",
    gender: "girl",
    family: "blue",
    src: "public/gender/girl-walk.webp",
    frames: 17,
    ...FAMILIES.blue,
    particles: 1500,
    seed: 20261215,
  },
  {
    name: "girl-red",
    gender: "girl",
    family: "red",
    src: "public/gender/girl-walk.webp",
    frames: 17,
    ...FAMILIES.red,
    particles: 1500,
    seed: 20261225,
  },
];

/** 确定性伪随机：同一输入永远产出同一张图 */
function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const mix = (a, b, k) => Math.round(a + (b - a) * k);

/** 黑底 + 指定 alpha 通道 → 高斯模糊 → 取模糊后的 alpha（0..255） */
async function blurAlpha(mask, w, h, sigma) {
  const black = Buffer.alloc(w * h * 3, 0);
  const buf = await sharp(black, { raw: { width: w, height: h, channels: 3 } })
    .joinChannel(mask, { raw: { width: w, height: h, channels: 1 } })
    .blur(sigma)
    .raw()
    .toBuffer();
  const alpha = Buffer.alloc(w * h);
  for (let i = 0; i < w * h; i++) alpha[i] = buf[i * 4 + 3];
  return alpha;
}

/** 纯色 + 指定 alpha 通道 → RGBA raw buffer（不经编码，直接用于 composite） */
async function colorize(rgb, alpha, w, h) {
  const color = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    color[i * 3] = rgb[0];
    color[i * 3 + 1] = rgb[1];
    color[i * 3 + 2] = rgb[2];
  }
  return sharp(color, { raw: { width: w, height: h, channels: 3 } })
    .joinChannel(alpha, { raw: { width: w, height: h, channels: 1 } })
    .raw()
    .toBuffer();
}

/**
 * 星尘粒子场（极柔和版）：轮廓内缘加权采样 → 外扩落点 →
 * 大而轻的柔晕（主色调）+ 极弱暖白芯，加性累积；无十字微芒。
 */
function drawAura(acc, w, h, mask, bandMid, variant, seed) {
  const rnd = mulberry32(seed);
  const COUNT = variant.particles;

  // 轮廓内缘像素列表（实体区内、四邻有透明处）
  const edge = [];
  let minY = h;
  let maxY = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (mask[i] > 127) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (mask[i - 1] <= 127 || mask[i + 1] <= 127 || mask[i - w] <= 127 || mask[i + w] <= 127) {
          edge.push(i);
        }
      }
    }
  }
  if (edge.length === 0) return;

  // 粒子调色盘：暖芯 / 主色 / 过渡 / 深色造层次
  const palette = [
    { col: variant.rim, k: 0.24 },
    { col: variant.primary, k: 0.44 },
    {
      col: [mix(variant.primary[0], variant.wide[0], 0.6), mix(variant.primary[1], variant.wide[1], 0.6), mix(variant.primary[2], variant.wide[2], 0.6)],
      k: 0.2,
    },
    { col: variant.deep, k: 0.12 },
  ];
  const pickCol = () => {
    const r = rnd();
    let acc0 = 0;
    for (const p of palette) {
      acc0 += p.k;
      if (r < acc0) return p.col;
    }
    return palette[1].col;
  };

  const put = (x, y, r, g, b, a) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const o = (y * w + x) * 4;
    acc[o] += r * a;
    acc[o + 1] += g * a;
    acc[o + 2] += b * a;
    acc[o + 3] += a;
  };

  let drawn = 0;
  for (let tries = 0; tries < COUNT * 24 && drawn < COUNT; tries++) {
    const ei = edge[Math.floor(rnd() * edge.length)];
    const ex = ei % w;
    const ey = (ei / w) | 0;

    // 头部光区 / 脚畔光区加权：头顶从轻（2.6→1.7，避免尘雾压住头发），脚畔密尘保留
    let weight = 1;
    if (ey < minY + 85) weight *= 1.7;
    if (ey > maxY - 75) weight *= 1.9;
    if (rnd() >= weight / 1.9) continue;

    // 外扩距离：多数紧贴（几 px），高斯式疏开，极少数飘远
    let dist;
    const roll = rnd();
    if (roll < 0.02) dist = 40 + rnd() * 55; // 远处散星
    else dist = rnd() * rnd() * 42 + 1.5;

    const ang = rnd() * Math.PI * 2;
    const px = Math.round(ex + Math.cos(ang) * dist);
    const py = Math.round(ey + Math.sin(ang) * dist * 0.86); // 纵向略收，贴合人形
    if (px < 1 || py < 1 || px >= w - 1 || py >= h - 1) continue;

    const bi = py * w + px;
    const band = bandMid[bi];
    const inside = mask[bi];
    // 落点必须在轮廓带或刚出轮廓：不能飘进身体深处，也不落到纯背景太远处
    if (inside > 200) continue;
    if (band < 12 && dist < 40) continue;

    drawn++;
    const col = pickCol();
    // 层次：~72% 柔微尘 / ~23.5% 柔亮粒 / ~4.5% 大星——极柔和版（无十字微芒）
    const tier = rnd();
    let r0, alpha;
    if (tier < 0.72) {
      r0 = 0.9 + rnd() * 0.75;
      alpha = 0.15 + rnd() * 0.22;
    } else if (tier < 0.955) {
      r0 = 1.4 + rnd() * 0.9;
      alpha = 0.26 + rnd() * 0.2;
    } else {
      r0 = 2.2 + rnd() * 1.1;
      alpha = 0.4 + rnd() * 0.14;
    }
    const R = r0 * 4.2;

    // 大而轻的柔晕为主体 + 极弱暖白芯（几乎融化）：加性累积
    for (let dy = -Math.ceil(R); dy <= Math.ceil(R); dy++) {
      for (let dx = -Math.ceil(R); dx <= Math.ceil(R); dx++) {
        const d = Math.hypot(dx, dy);
        if (d > R) continue;
        const f = 1 - d / R;
        put(px + dx, py + dy, col[0], col[1], col[2], alpha * 0.66 * f * f);
      }
    }
    for (let dy = -Math.ceil(r0); dy <= Math.ceil(r0); dy++) {
      for (let dx = -Math.ceil(r0); dx <= Math.ceil(r0); dx++) {
        const d = Math.hypot(dx, dy);
        if (d > r0) continue;
        const f = 1 - d / r0;
        put(px + dx, py + dy, variant.rim[0], variant.rim[1], variant.rim[2], alpha * 0.18 * f * f);
      }
    }
  }
}

/** 烘焙一组体外光环层（seedShift 区分 A/B 两组撒点布局） */
async function bakeAura(v, seedShift, out) {
  const meta = await sharp(v.src).metadata();
  const W = meta.width;
  const H = meta.height;
  if (H !== FH) throw new Error(`${v.src} 高度 ${H} ≠ ${FH}`);
  const frameCount = Math.round(W / FW);
  if (frameCount !== v.frames) {
    throw new Error(`${v.src} 帧数 ${frameCount} ≠ ${v.frames}`);
  }

  const outSheet = Buffer.alloc(W * H * 4, 0);

  for (let f = 0; f < v.frames; f++) {
    // 1) 取原始帧 RGBA（只用于轮廓与体外裁切，不进入输出）
    const { data: frame } = await sharp(v.src)
      .extract({ left: f * FW, top: 0, width: FW, height: FH })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    // 2) 实体化轮廓掩码：压掉半透明噪边，同时保留边缘平滑
    const mask = Buffer.alloc(FW * FH);
    for (let i = 0; i < FW * FH; i++) {
      mask[i] = Math.min(255, frame[i * 4 + 3] * 2.2);
    }
    // 体外裁切系数：1 - 实体度（σ3 模糊）；/170 比 /200 回撤更多，光离头发/衣缘远一点
    const bodyBlur = await blurAlpha(mask, FW, FH, 3);
    const exterior = new Float32Array(FW * FH);
    for (let i = 0; i < FW * FH; i++) {
      exterior[i] = Math.max(0, 1 - bodyBlur[i] / 170);
    }

    // 3) 柔光层：白热亮芯贴边 → 主色 → 过渡 → 宽软晕（原画质感）
    const layers = [];
    const specs = [
      { sigma: 1.2, tint: v.rim, alphaScale: 0.95 },
      { sigma: 4, tint: v.primary, alphaScale: 0.8 },
      {
        sigma: 10,
        tint: [mix(v.primary[0], v.wide[0], 0.25), mix(v.primary[1], v.wide[1], 0.25), mix(v.primary[2], v.wide[2], 0.25)],
        alphaScale: 0.62,
      },
      {
        sigma: 21,
        tint: [mix(v.primary[0], v.wide[0], 0.55), mix(v.primary[1], v.wide[1], 0.55), mix(v.primary[2], v.wide[2], 0.55)],
        alphaScale: 0.36,
      },
    ];
    let bandMid = null;
    for (const s of specs) {
      const a = await blurAlpha(mask, FW, FH, s.sigma);
      if (s.sigma === 10) bandMid = a;
      layers.push(await colorize(s.tint, a, FW, FH));
    }
    for (let li = 0; li < layers.length; li++) {
      const scale = specs[li].alphaScale;
      const buf = layers[li];
      for (let i = 0; i < FW * FH; i++) {
        buf[i * 4 + 3] = Math.min(255, buf[i * 4 + 3] * scale * exterior[i]);
      }
    }

    // 4) 星尘粒子场（加性累积 → 钳制）→ 轻微融芯 → 体外裁切
    const acc = new Float32Array(FW * FH * 4);
    drawAura(acc, FW, FH, mask, bandMid, v, v.seed * 31 + seedShift * 977 + f * 131);
    const specks = Buffer.alloc(FW * FH * 4);
    for (let i = 0; i < FW * FH; i++) {
      const o = i * 4;
      const aSum = acc[o + 3];
      if (aSum < 0.0015) continue;
      // 累积 RGB 是预乘值 → 除回累计强度得到 straight alpha 的平均色
      specks[o] = Math.min(255, Math.round(acc[o] / aSum));
      specks[o + 1] = Math.min(255, Math.round(acc[o + 1] / aSum));
      specks[o + 2] = Math.min(255, Math.round(acc[o + 2] / aSum));
      specks[o + 3] = Math.min(255, Math.round(aSum * 255));
    }
    // 粒子层整体微模糊（仅 alpha，RGB 保持平均色）：把残留的单像素亮芯融进星尘场
    const a0 = Buffer.alloc(FW * FH);
    for (let i = 0; i < FW * FH; i++) a0[i] = specks[i * 4 + 3];
    const aSoft = await blurAlpha(a0, FW, FH, 1.4);
    for (let i = 0; i < FW * FH; i++) {
      specks[i * 4 + 3] = Math.min(255, Math.round(aSoft[i] * exterior[i]));
    }

    // 5) 叠合：宽晕在下 → 亮芯在上 → 星尘粒子（体外光环，不含人物本体）
    const rawFrame = { raw: { width: FW, height: FH, channels: 4 } };
    const composed = await sharp(layers[3], rawFrame)
      .composite([
        { input: layers[2], ...rawFrame, blend: "over" },
        { input: layers[1], ...rawFrame, blend: "over" },
        { input: layers[0], ...rawFrame, blend: "over" },
        { input: specks, ...rawFrame, blend: "over" },
      ])
      .raw()
      .toBuffer();

    // 6) 画布顶边渐隐（前 44px smoothstep）：宽晕贴到画框顶被硬切会形成「压顶线」，
    //    走路头顶起伏时光晕像顶着头发；渐隐后顶部自然消散
    for (let y = 0; y < 44; y++) {
      const t = y / 44;
      const fade = t * t * (3 - 2 * t); // smoothstep
      for (let x = 0; x < FW; x++) {
        const o = (y * FW + x) * 4 + 3;
        composed[o] = Math.round(composed[o] * fade);
      }
    }

    // 7) 拷进输出画布
    for (let y = 0; y < FH; y++) {
      const srcStart = y * FW * 4;
      const dstStart = (y * W + f * FW) * 4;
      composed.copy(outSheet, dstStart, srcStart, srcStart + FW * 4);
    }
  }

  await sharp(outSheet, { raw: { width: W, height: H, channels: 4 } })
    .webp({ quality: 86, alphaQuality: 90, effort: 5 })
    .toFile(out);

  console.log(`✓ ${out}（${W}x${H}，${v.frames} 帧）`);
}

const only = process.argv[2];
for (const v of VARIANTS) {
  if (only && only !== v.gender && only !== v.name) continue;
  await bakeAura(v, 0, `public/gender/${v.gender}-walk-glow-${v.family}.webp`);
}
