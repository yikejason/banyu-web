"use client";

import { useEffect, useRef, useState } from "react";

/**
 * 星球页男生站立视频：无背景人物视频（public/videos/boy-idle-matte.webm，
 * 源 1.mp4 经 RVM 抠像——不经过绿幕，像素零损耗；VP9 alpha 编码，Chrome/
 * Firefox 原生渲染透明度；720x1280 = 源全画面；镜头推进已烘在视频像素里：
 * 8s 匀加速至 ≈1.72 倍、不动点≈画面 56% 高）。
 * 页面几何（2026-12-14 用户「一开始不应该这么小 而应该放在静态人物这个
 * 位置」）：画框放大到 198.6% figure 高（top -82.5%），首帧人物与静态
 * boy.png 站位逐像素对齐（见 globals.css .planet-char-video）。
 * 推镜驱动（2026-12-14 用户「背景的推进速度和人物要一样」+「最后陷进去
 * 了 不能陷进去」+「推进卡顿」+「最后表情不对」）：rAF 单时钟两阶段——
 * 阶段一（0→5s）视频播放表情弧线（闭眼→抬头睁眼→闭眼低头），烘焙推镜
 * s_b(t) 同时驱动背景（0.94×s_b）与光圈星光；阶段二视频定格在冥想姿态
 * （5s 处眼睛完全闭合、头部低垂，头部位于画面 39.1% 高、天然低于能量
 * 球区域），虚拟时钟续推，画框以头部为锚点（transform-origin 39.14%）
 * 按衔接速率放大——头部保持原位、画框底缘移出视口无切割，背景用
 * 「内层烘焙缩放 × 外层画框缩放」双层嵌套复合同一复合变换。直接写各层
 * style.scale 而不走 main 的 CSS 变量：自定义属性继承会令整棵子树逐帧
 * 重算样式（卡顿根源），已配合 will-change 预提升合成层。
 * 冻结帧锁定：IAB/移动端在页面隐藏时会把视频重置回 0 并暂停——冻结后
 * 内容必须停在冻结帧，被外部重置就恢复定位并保持暂停。
 * onState 驱动 main 的 .pl-video-on 与 figure 的 .pl-video-run；
 * onLit（推近尾声/回退）当前无人消费。
 * 兜底：Safari/iOS 对 VP9 alpha 支持不完整、视频加载失败、自动播放被拦、
 * 3s 内没起播 → 回退静态 boy.png。
 */

/* 首帧看门狗：超时仍没起播就当视频不可用，回退静态原图 */
const FIRST_FRAME_TIMEOUT = 3000;

/* 冻结点（视频内容秒）：源片表情弧线 0s 闭眼低头 → 1s 抬头睁眼 → 4s 起
   闭眼低头，5s 处眼睛完全闭合、头部低垂（冥想定格姿态），且此帧头部位
   于画面 39.1% 高——天然低于页面上能量球区域（舞台 17~25%），冻结后以
   头部为锚点放大画框，头部保持原位不与能量球相撞，画框底缘随之移出
   视口（用户「最后表情不对」「不能陷进去」） */
const FREEZE_AT = 5.0;
/* 推镜曲线在冻结点的速率（每秒缩放增量）：冻结后画框放大速率与之衔接，
   总进度速率连续不顿挫 */
const SB_SLOPE_AT_FREEZE = 0.1;

/* 推镜曲线表 [视频秒, 缩放]：源片实测（头部宽度刚性特征与头脚距混合），
   不动点≈画面 56% 高；线性插值、末端夹取 */
const PUSH_TABLE: Array<[number, number]> = [
  [0.0, 1.0],
  [1.0, 1.02],
  [2.0, 1.09],
  [3.0, 1.17],
  [4.0, 1.28],
  [5.0, 1.37],
  [6.0, 1.47],
  [7.0, 1.62],
  [8.0, 1.72],
];

function pushScale(t: number): number {
  const x = Math.min(Math.max(t, 0), 8.0);
  for (let i = 1; i < PUSH_TABLE.length; i++) {
    const [t0, s0] = PUSH_TABLE[i - 1];
    const [t1, s1] = PUSH_TABLE[i];
    if (x <= t1) return s0 + ((x - t0) / (t1 - t0)) * (s1 - s0);
  }
  return PUSH_TABLE[PUSH_TABLE.length - 1][1];
}

export type BoyVideoState = "idle" | "video" | "fallback";

type Props = {
  fallbackSrc: string;
  src?: string;
  onState?: (state: BoyVideoState) => void;
  onLit?: (lit: boolean) => void;
};

export default function BoyIdleVideo({
  fallbackSrc,
  /* v 参数破缓存：素材重编码后同名覆盖，避免浏览器拿旧视频 */
  src = "/videos/boy-idle-matte.webm?v=3",
  onState,
  onLit,
}: Props) {
  /* png=静态原图（视频不可用回退）；video=人物视频（原生 alpha） */
  const [mode, setMode] = useState<"png" | "video">("png");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  /* 回调走 ref：effect 只随 src 跑一次，不因父组件重渲染重启视频 */
  const onStateRef = useRef(onState);
  const onLitRef = useRef(onLit);
  useEffect(() => {
    onStateRef.current = onState;
    onLitRef.current = onLit;
  });

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let released = false;
    let playing = false;

    const setLit = () => {
      if (!released) onLitRef.current?.(true);
    };
    /* 回退静态原图：人物层交还 .planet-char-stand，光效按静态行为立即起。
       released 守卫：React 开发模式 effect 双跑时，第一遍被清理的 play()
       会以 AbortError reject——那是过期的失败，不能误触发回退 */
    const fallback = () => {
      if (released) return;
      released = true;
      video.pause();
      setMode("png");
      onStateRef.current?.("fallback");
      setLit();
    };
    const onPlaying = () => {
      if (released) return;
      playing = true;
      setMode("video");
      onStateRef.current?.("video");
    };
    const onError = () => fallback();

    video.addEventListener("playing", onPlaying);
    video.addEventListener("error", onError);

    video.load();
    void video.play().catch(() => {
      /* 自动播放被拦：playing 兜底超时会回退静态原图 */
    });
    /* 起播兜底：一段时间内没进入播放态就回退静态原图 */
    const watchdog = window.setTimeout(() => {
      if (!playing) fallback();
    }, FIRST_FRAME_TIMEOUT);

    return () => {
      released = true;
      clearTimeout(watchdog);
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("error", onError);
      video.pause();
      onStateRef.current?.("idle");
      if (playing) onLitRef.current?.(false);
    };
  }, [src]);

  /* 推镜单时钟两阶段驱动（见文件头注释）：视频起播后每帧把进度直接写到
     各层 style.scale——不走 main 上的 CSS 变量：自定义属性继承会让整棵
     子树逐帧重算样式（卡顿根源），直接写元素自身只触发该层合成更新。
     阶段一（0→FREEZE_AT）：视频播放表情弧线，烘焙推镜 s_b(t) 同时驱动
     背景（0.94×s_b）与光圈星光（s_b），单一锚点天然锁定。
     阶段二（冻结后）：视频定格在冥想姿态，虚拟时钟续推——画框以头部为
     锚点按衔接速率放大（头部保持原位、底缘移出视口），背景用「内层烘焙
     缩放 × 外层画框缩放」双层嵌套精确复合同一复合变换，光圈星光按总
     进度缩放（此时已随脚部出画，不可见） */
  useEffect(() => {
    if (mode !== "video") return;
    const video = videoRef.current;
    const scene = video?.closest(".planet-scene") as HTMLElement | null;
    if (!video || !scene) return;

    const layers = {
      bgOuter: scene.querySelector<HTMLElement>(".planet-video-bg-outer"),
      bgInner: scene.querySelector<HTMLElement>(".planet-video-bg"),
      ripple: scene.querySelector<HTMLElement>(".gender-fx"),
      sparks: scene.querySelector<HTMLElement>(".planet-spark-dust"),
      stars: scene.querySelector<HTMLElement>(".gender-ripple-stars"),
      flow: scene.querySelector<HTMLElement>(".planet-char-flow"),
      figure: scene.querySelector<HTMLElement>(".planet-figure"),
    };
    const lastValues = new Map<HTMLElement, string>();
    const setScale = (el: HTMLElement | null, v: number) => {
      if (!el) return;
      const str = v.toFixed(4);
      if (lastValues.get(el) !== str) {
        el.style.scale = str;
        lastValues.set(el, str);
      }
    };

    let raf = 0;
    let cancelled = false;
    let frozen = false;
    let freezeWall = 0;
    const sbAtFreeze = pushScale(FREEZE_AT);

    /* 冻结帧锁定：IAB/移动端在页面隐藏时会把视频重置回 0 并暂停——冻结后
       内容必须停在冻结帧，被外部重置就恢复定位并保持暂停（2026-12-14
       用户「最后直接回到视频最开始的位置停下来」：重置后人物内容瞬变
       第 0 帧小全身，看起来就是缩放中的角色弹回了开头）。监听器覆盖
       推镜停摆后的静置期（页面隐藏时媒体事件照常派发） */
    const enforceFreezeFrame = () => {
      if (cancelled || !frozen) return;
      if (!video.seeking && Math.abs(video.currentTime - FREEZE_AT) > 0.2) {
        video.currentTime = FREEZE_AT;
      }
      if (!video.paused) video.pause();
    };
    const onFrozenMediaEvent = () => enforceFreezeFrame();

    const tick = () => {
      if (cancelled) return;
      let t = video.currentTime;
      if (!frozen && t >= FREEZE_AT) {
        frozen = true;
        freezeWall = performance.now();
        video.pause();
        enforceFreezeFrame();
        layers.figure?.classList.add("pl-video-frozen");
        video.addEventListener("seeking", onFrozenMediaEvent);
        video.addEventListener("emptied", onFrozenMediaEvent);
        video.addEventListener("pause", onFrozenMediaEvent);
      }
      if (frozen) {
        enforceFreezeFrame();
        t = FREEZE_AT + (performance.now() - freezeWall) / 1000;
      }
      let sb: number;
      let total: number;
      let elementScale: number;
      if (!frozen) {
        /* 阶段一：视频播放，烘焙推镜即人物进度 */
        sb = pushScale(t);
        total = sb;
        elementScale = 1;
      } else {
        /* 阶段二：视频定格，虚拟时钟续推；画框放大速率衔接冻结点曲线
           速率（总进度速率连续），头部锚定不浮 */
        sb = sbAtFreeze;
        elementScale = 1 + (SB_SLOPE_AT_FREEZE / sb) * (t - FREEZE_AT);
        total = sb * elementScale;
      }
      setScale(video, elementScale);
      setScale(layers.bgInner, 0.94 * sb);
      setScale(layers.bgOuter, frozen ? elementScale : 1);
      for (const el of [layers.ripple, layers.sparks, layers.stars]) {
        setScale(el, total);
      }
      setScale(layers.flow, frozen ? elementScale : 0);
      if (frozen && t >= 8.0) return; /* 推镜收尾：终值已写，停摆 */
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      video.removeEventListener("seeking", onFrozenMediaEvent);
      video.removeEventListener("emptied", onFrozenMediaEvent);
      video.removeEventListener("pause", onFrozenMediaEvent);
      video.style.scale = "";
      layers.figure?.classList.remove("pl-video-frozen");
      for (const el of Object.values(layers)) {
        if (el) el.style.scale = "";
      }
    };
  }, [mode]);

  return (
    <>
      {/* 静态原图层：视频没起来时兜底（与女生 .planet-char-stand 同类） */}
      <span
        aria-hidden
        className="planet-char-stand"
        style={{
          backgroundImage: `url(${fallbackSrc})`,
          visibility: mode === "png" ? "visible" : "hidden",
        }}
      />
      <video
        ref={videoRef}
        src={src}
        muted
        playsInline
        preload="auto"
        aria-hidden
        className="planet-char-video"
      />
    </>
  );
}
