// 中心光圈星光粒子 v27（2026-12-06 用户「手机上点击人物 差不多一秒才反应过来」
// ——v24 给每颗星挂 clip-path（每颗一个遮罩渲染面）+drop-shadow（每颗一个滤镜
// 离屏模糊面），170 颗×2 人=680 个昂贵渲染面，切换瞬间（动画恢复+两层淡入）
// 在手机 GPU 上栅格化爆炸=点击后约 1s 无响应）。**渲染降载三件套**：
// ① 星形+辉光预烘焙成 SVG data-URI 背景（globals.css 三档 --star-svg-s/m/l，
//   形状/配色与 v24 完全一致）→ 零 clip-path 零 filter，纯位图绘制
// ② 全部星星 span JSX **模块级提升为常量**（元素引用稳定）→ 父组件切换重渲染时
//   React 对 340 颗星零 diff 零重建（原来每次点击都重建 340 个内联 style 对象）
// ③ v26 的两层 will-change+空闲动画暂停继续生效
// - 元素盒=星形+辉光总占位（盒比星本体大：小 2.4-3.6 / 中 7-10.5 / 大 14-22px，
//   星本体占盒约 76%/52%/44%）；left/top/居中 translate/twinkle/漂浮全沿 v25
// mulberry32(20261206) 确定性；粒子 <span> 非 <i>（.gender-ripple i 是环带专属）。
const STAR_COUNT = 170;
const RING_INNER = 0.28; // 椭圆归一化半径（1.0 = 涟漪盒椭圆边界）；内洞=环绕脚
const RING_OUTER = 0.9;
const FLOAT_RATIO = 0.12; // 漂浮粒子占比

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Star = {
  key: number;
  left: string;
  top: string;
  box: string; // 元素盒尺寸（星形+辉光总占位），星本体占比烘在 SVG 里
  sizeClass: "s" | "m" | "l";
  animName: string;
  animDur: string;
  animDelay: string;
  floating: boolean;
};

// 椭圆归一化坐标：r=1 落在涟漪盒椭圆边界（盒 10:3 自带平面透视）
const posPct = (ang: number, r: number) => ({
  left: `${(50 + Math.cos(ang) * r * 50).toFixed(2)}%`,
  top: `${(50 + Math.sin(ang) * r * 50).toFixed(2)}%`,
});

const STARS: Star[] = (() => {
  const rand = mulberry32(20261206);
  const list: Star[] = [];

  for (let i = 0; i < STAR_COUNT; i++) {
    const ang = rand() * Math.PI * 2;

    // 拒绝采样：密度向心（外圈舍弃概率 t·0.72）→ 环脚一圈最密、向外渐稀
    let r = RING_INNER;
    for (let tries = 0; tries < 20; tries++) {
      const cand = RING_INNER + rand() * (RING_OUTER - RING_INNER);
      const t = (cand - RING_INNER) / (RING_OUTER - RING_INNER);
      if (rand() > t * 0.72) {
        r = cand;
        break;
      }
    }

    // 亮度渐变已烘进 SVG 档位（星心亮→星尖略淡），无需逐颗计算
    const { left, top } = posPct(ang, r);

    // 动画组装：全部慢速闪耀（twinkle 2.6~6s）+ 负延迟错相；12% 叠加漂浮
    const floating = rand() < FLOAT_RATIO;
    const names = ["twinkle"];
    const durs = [`${(2.6 + rand() * 3.4).toFixed(2)}s`];
    const dels = [`${(-rand() * 6).toFixed(2)}s`];
    if (floating) {
      names.push("gender-star-float");
      durs.push(`${(4.5 + rand() * 3).toFixed(2)}s`);
      dels.push(`${(-rand() * 7).toFixed(2)}s`);
    }

    // 三档：大星 10%（盒 14-22，星本体+强光晕）/ 中星 30%（7-10.5+微光晕）/
    // 小星 60%（2.4-3.6 纯星形）
    let box: number;
    let sizeClass: Star["sizeClass"];
    const type = rand();
    if (type < 0.1) {
      sizeClass = "l";
      box = 14 + rand() * 8;
    } else if (type < 0.4) {
      sizeClass = "m";
      box = 7 + rand() * 3.5;
    } else {
      sizeClass = "s";
      box = 2.4 + rand() * 1.2;
    }

    list.push({
      key: i,
      left,
      top,
      box: `${box.toFixed(2)}px`,
      sizeClass,
      animName: names.join(", "),
      animDur: durs.join(", "),
      animDelay: dels.join(", "),
      floating,
    });
  }
  return list;
})();

// v27：星星 span 全部模块级烘焙成静态 JSX 常量——元素引用稳定，
// 切换人物触发父组件重渲染时 React 直接跳过这 340 颗星的 diff（原来每次
// 点击都要新建 340 个 style 对象并逐颗比对属性，手机 dev 模式下上百 ms）
const STAR_SPANS = STARS.map((s) => (
  <span
    key={s.key}
    className={`gender-star gender-star--${s.sizeClass}${s.floating ? " gender-star--fl" : ""}`}
    style={{
      position: "absolute",
      left: s.left,
      top: s.top,
      width: s.box,
      height: s.box,
      animationName: s.animName,
      animationDuration: s.animDur,
      animationDelay: s.animDelay,
      animationIterationCount: "infinite",
      animationTimingFunction: "ease-in-out",
      animationFillMode: "both",
    }}
  />
));

export function GenderRippleStars() {
  return (
    <span className="gender-ripple-stars" aria-hidden>
      {STAR_SPANS}
    </span>
  );
}
