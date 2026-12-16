"use client";

import { useCallback, useEffect, useRef, useState, type HTMLAttributes } from "react";

/**
 * 星球页男生站立视频：无背景人物视频（public/videos/boy-idle-matte.webm，
 * 源 1.mp4 经 RVM 抠像——不经过绿幕，像素零损耗；VP9 alpha 编码，Chrome/
 * Firefox 原生渲染透明度；720x1280 = 源全画面；镜头推进已烘在视频像素里：
 * 8s 匀加速至 ≈1.72 倍、不动点≈画面 56% 高）。
 * 页面几何（2026-12-14 用户「一开始不应该这么小 而应该放在静态人物这个
 * 位置」）：画框放大到 198.6% figure 高（top -82.5%），首帧人物与静态
 * boy.png 站位逐像素对齐（见 globals.css .planet-char-video）。
 * 推镜驱动（2026-12-16 用户「腿部不要陷进地下 自然推进到界面边缘 推进
 * 要平滑 不要抖动」重构）：rAF 单时钟两阶段，时钟取「已呈现帧」的
 * mediaTime——源片 24fps，像素逐帧跳变；若背景按插值的 currentTime
 * 平滑推进，脚部与平台每帧相对错动即腿部抖动，rVFC 锁步后帧间所有
 * 图层一起保持不动。0→5s 播放源片：烘焙曲线 s_b(t) 驱动背景内层与
 * 脚下光圈/星光，画框过扫描 S=1+K(s_b−1) 驱动 figure 外层与背景外层
 * ——脚部与平台严格同步，且画框底边先落到屏幕底边之下，腿部沿地面
 * 滑到界面边缘才出画（不再半空裁断＝陷进地下）。视频 0→8s 连续播放
 * 不冻结（2026-12-16 用户「播放着后面为什么就定格不动了」，原 5s 定格
 * +虚拟推镜方案废弃），人物全程呼吸动作。8s 结束后定格到 SETTLE_AT 帧
 * （逐帧实测双脚最平、头部最正的立正帧，2026-12-16 用户「播放完最后
 * 定格在立正的一帧」），按实测人物高度比反向 scale + translate 把脚底
 * 钉回首帧平台站位；页面状态保持 "video"，背景双层留 scale 1，::before
 * 动画不重播。直接写各层 style.scale，避免 main 上继承式
 * CSS 变量造成整棵子树逐帧重算样式。
 * onState 驱动 main 的 .pl-video-on 与 figure 的 .pl-video-run；
 * onLit（推近尾声/回退）当前无人消费。
 * 劫持规避（2026-12-16 用户手机截图：视频被浏览器接管成原生播放器——
 * 进度条/暂停/全屏与「畅播」角标，电脑上正常）：国产内核/厂商浏览器把
 * 「可见 <video> 的播放」一律劫持为原生播放器，playsinline 拦不住。
 * 触屏设备（pointer: coarse）改走「隐藏解码源 + canvas 逐帧绘制」：两个
 * video 降级为 2px 透明解码源（.planet-char-video-src，display:none 会
 * 停帧所以用 opacity），呈现层换成 canvas（吃 .planet-char-video 画框
 * 几何，drawImage 保留 alpha）——canvas 不在劫持范围。判定放 useState
 * 初始化器：组件只在客户端挂载（SSR 不输出本组件 HTML），首帧即最终
 * 形态上屏，不存在「先可见再隐藏」的劫持窗口；桌面保持已验证的直渲染
 * 路径不动。
 * 兜底：Safari/iOS、部分安卓浏览器不支持 VP9 alpha、视频加载失败、
 * 自动播放被拦、3s 内没起播 → 隐藏视频并回退静态 boy.png。
 */

/* 首帧看门狗：超时仍没起播就当视频不可用，回退静态原图 */
const FIRST_FRAME_TIMEOUT = 3000;
/* 光效变体加载失败时的重试源：金色原片（保证能播，只是光效不换色），
   避免直接掉到静态 boy.png——静态图自带金色光，蓝漠/赤焰星球上出戏 */
const GOLD_SRC = "/videos/boy-idle-matte.webm?v=3";

/* 视频「原生播放器接管」抑制属性兜底（2026-12-16 手机截图问题）：个别
   内核对隐藏视频仍弹接管条，X5/QQ、UC 等国产内核认这些私有属性——
   桌面浏览器按未知属性透传，无任何副作用 */
const TAKEOVER_ATTRS = {
  "webkit-playsinline": "",
  "x5-playsinline": "true",
  "x5-video-player-type": "h5-page",
  "x-webkit-airplay": "deny",
} as unknown as HTMLAttributes<HTMLVideoElement>;

/* 画框过扫描系数（2026-12-16 用户「腿部不要陷进地下 自然推进到界面
   边缘」）：画框首帧与静态站位对齐后，底边正好停在舞台 95% 高处（屏幕
   底边上方 5%）——腿一越过画框底边就被半空裁断，看起来是陷进地里。
   阶段一在烘焙推镜 sb 之上给 figure 外层与背景外层叠加 S=1+K(sb−1)，
   把画框底边压到屏幕底边之下：腿触到画框底边时 sb≈1.226，需 S≥1.074
   （即 K≥0.327 的硬性下限），取 0.35 留出逐帧量化的余量。首帧 S=1，
   不动 2026-12-14 的静态站位对齐。 */
const OVERSCAN_K = 0.35;
/* 终帧定格参数（2026-12-16 用户「播放完在人物视频里选一帧立正的最后
   定格」）：源片 0~3s 逐帧 alpha-bbox 实测「立正程度」——双脚左右最低
   点高差 feetDy、头部/躯干水平中心偏差 headOff。首帧 feetDy=+4（全尺寸
   8px，左脚微前）、headOff=−1.2（头略偏）；t=1.2s 双脚齐平（+1≈2px）、
   头部最居中（−0.3），故选为定格帧。该帧烘焙缩放已把人物放大（半尺寸
   canvas 人物高 313 vs 首帧 307），定格时反向补偿： */
const SETTLE_AT = 1.2;
/* 人物高度补偿 = bboxH(首帧)/bboxH(1.2s) = 307/313（同法实测）。
   ⚠️ 补偿值同时写死在 CSS .planet-char-video-settle（停靠视频用），
   两处需手动同步 */
const SETTLE_SCALE = 0.9808;
/* 脚底钉回：默认中心原点缩放后脚底落在 85.07% 舞台高（中心 39.4% +
   (85.96−39.4)×0.9808；1.2s 帧脚底在画面 91.87% 高 → 未补偿时舞台
   85.96%），比首帧脚底 85.62% 高 0.55% 舞台高；换算为元素高的 0.5%，
   加在居中 translate 之后（独立属性顺序 translate→scale，缩放围绕
   元素中心，平移整体下移） */
const SETTLE_TRANSLATE_Y = 0.5;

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
  src = GOLD_SRC,
  onState,
  onLit,
}: Props) {
  /* loading=起播前静态占位；png=视频不可用回退；video=已验证透明通道的人物视频 */
  const [mode, setMode] = useState<"loading" | "png" | "video">("loading");
  /* 光效变体加载失败后的重试标记：记录是哪个传入源失败的——切星球
     （src 变化）后标记自动失效，新变体先自己试一次（纯派生，无 effect） */
  const [retryFor, setRetryFor] = useState<string | null>(null);
  /* 实际加载源：变体失败 → 金色原片重试一次 */
  const effectiveSrc = retryFor === src ? GOLD_SRC : src;
  /* fallback 标记重试时读当前 src 用（effect 依赖只跟加载源） */
  const srcRef = useRef(src);
  useEffect(() => {
    srcRef.current = src;
  }, [src]);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  /* 终帧停靠视频（同源第二解码器）：提前 seek 到立正帧暂停待命，推镜
     结束时与主视频原子切换——主视频回 seek 的解码停顿不占画面
     （2026-12-16 用户「回退到立正状态有点卡顿 需要立即切到立正画面」） */
  const settleRef = useRef<HTMLVideoElement | null>(null);
  /* 回调走 ref：effect 只随 src 跑一次，不因父组件重渲染重启视频 */
  const onStateRef = useRef(onState);
  const onLitRef = useRef(onLit);
  useEffect(() => {
    onStateRef.current = onState;
    onLitRef.current = onLit;
  });

  /* 移动端浏览器「原生播放器接管」规避（2026-12-16 用户手机截图：人物
     视频被浏览器接管成原生播放器——进度条/暂停/全屏与「畅播」角标，
     电脑上正常）：国产内核/厂商浏览器把「可见 <video> 的播放」一律劫持
     为原生播放器，playsinline 等属性拦不住。触屏设备（pointer: coarse）
     改走业界通用的「隐藏解码源 + canvas 逐帧绘制」：两个 video 降级为
     2px 透明解码源（.planet-char-video-src；display:none 会停帧所以用
     opacity），呈现层换成 canvas（吃 .planet-char-video 画框几何，
     drawImage 保留 alpha 通道）——canvas 不在视频劫持范围内。桌面保持
     已验证的直渲染路径不动。判定放 useState 初始化器：本组件只在
     companionId 就绪后客户端挂载（page.tsx character 为 null 时不渲染），
     SSR 从不输出本组件 HTML，无水合不一致问题——canvasMode 首次渲染即
     最终值，视频以隐藏解码源形态上屏，不存在「先可见再隐藏」的劫持窗口 */
  const [canvasMode] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(pointer: coarse)").matches,
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  /* 把视频当前已解码帧画到呈现 canvas（仅 canvas 模式；桌面直渲染不
     经过这里）。源片 720x1280 与 canvas 位图 1:1，无重采样 */
  const drawFrame = useCallback(
    (video: HTMLVideoElement) => {
      const canvas = canvasRef.current;
      if (!canvasMode || !canvas) return;
      const context = canvas.getContext("2d");
      if (!context) return;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
    },
    [canvasMode],
  );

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
       会以 AbortError reject——那是过期的失败，不能误触发回退。
       光效变体（蓝漠/赤焰）加载失败时先退回金色原片重试，不掉静态图。 */
    const fallback = () => {
      if (released) return;
      released = true;
      video.pause();
      if (effectiveSrc !== GOLD_SRC) {
        setRetryFor(srcRef.current);
        return;
      }
      setMode("png");
      onStateRef.current?.("fallback");
      setLit();
    };
    const onPlaying = () => {
      if (released) return;
      /* 部分安卓浏览器会成功播放 VP9，却忽略 alpha，把源片金色背景整块
         显示出来。源片左上角必为透明，读取该像素即可识别这种情况。 */
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 1;
        canvas.height = 1;
        const context = canvas.getContext("2d");
        if (!context) {
          fallback();
          return;
        }
        context.drawImage(video, 0, 0, 1, 1, 0, 0, 1, 1);
        if (context.getImageData(0, 0, 1, 1).data[3] >= 16) {
          fallback();
          return;
        }
      } catch {
        fallback();
        return;
      }
      playing = true;
      /* canvas 模式首帧同步绘制：mode 翻 "video" 后静态图隐藏，若 canvas
         还没像素会露一帧背景（桌面直渲染无此间隙） */
      drawFrame(video);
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
  }, [effectiveSrc, drawFrame]);

  /* 推镜单时钟驱动（图层分工见文件头注释）：视频 0→8s 连续播放不冻结
     （2026-12-16 用户「播放着后面为什么就定格不动了」），所有图层按
     「已呈现帧」的 mediaTime 锁步取值，帧间保持不动，与 24fps 像素零
     相对错动。 */
  useEffect(() => {
    if (mode !== "video") return;
    const video = videoRef.current;
    const scene = video?.closest(".planet-scene") as HTMLElement | null;
    if (!video || !scene) return;
    /* canvas 模式的呈现层（canvasMode 首帧即终值，effect 启动时已挂载；
       effect 启动即捕获，清理函数不重读 ref） */
    const canvas = canvasRef.current;

    const layers = {
      bgOuter: scene.querySelector<HTMLElement>(".planet-video-bg-outer"),
      bgInner: scene.querySelector<HTMLElement>(".planet-video-bg"),
      ripple: scene.querySelector<HTMLElement>(".gender-fx"),
      sparks: scene.querySelector<HTMLElement>(".planet-spark-dust"),
      stars: scene.querySelector<HTMLElement>(".gender-ripple-stars"),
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

    /* rVFC 锁步时钟：video.currentTime 是插值的连续时间，背景按它平滑
       推进而人物像素逐帧跳变，脚部/平台接触线每帧相对错动（腿部抖动）。
       改取已呈现帧的 mediaTime：背景与人物同一帧时刻取曲线，无 rVFC 的
       浏览器回退 currentTime（退化为旧行为）。 */
    let mediaT = 0;
    let vfcId = 0;
    const hasVFC = typeof video.requestVideoFrameCallback === "function";
    const onVideoFrame = (_now: number, meta: { mediaTime: number }) => {
      mediaT = meta.mediaTime;
    };

    /* 终帧预载：停靠视频提前 seek 到立正帧（解码成本在进场早期支付），
       seeked 后即可零解码原子切换。 */
    const settle = settleRef.current;
    let settleReady = false;
    if (settle) {
      settle.pause();
      if (settle.readyState >= 2 && Math.abs(settle.currentTime - SETTLE_AT) <= 0.05) {
        settleReady = true;
      } else {
        settle.addEventListener(
          "seeked",
          () => {
            settleReady = true;
          },
          { once: true },
        );
        const prepSeek = () => {
          settle.currentTime = SETTLE_AT;
        };
        if (settle.readyState >= 1) prepSeek();
        else settle.addEventListener("loadedmetadata", prepSeek, { once: true });
      }
    }

    let raf = 0;
    let cancelled = false;
    let settled = false;

    const tick = () => {
      if (cancelled) return;
      if (hasVFC) vfcId = video.requestVideoFrameCallback(onVideoFrame);
      /* canvas 模式逐帧呈现：画当前已解码帧（源片 24fps，重复 blit 同一
         帧与像素零相对错动，GPU blit 开销可忽略） */
      drawFrame(video);
      const t = hasVFC ? mediaT : video.currentTime;
      if (!settled && (t >= 8.0 || video.ended)) {
        /* 推镜结束（2026-12-16 用户「播放完在人物视频里选一帧立正的最后
           定格」「立即切到立正画面 流畅 不卡顿」）：定格到实测双脚最平、
           头部最正的 SETTLE_AT 帧。该帧烘焙缩放已把人物放大，按实测高度
           比反向 scale、translate 把脚底钉回首帧的平台站位。页面状态保持
           "video"（不走回退路径），背景双层留在 scale 1，::before 动画不
           会重播。video.ended 兜底：末帧 mediaTime 若略小于 8.0（源片
           24fps 量化），播放结束也能进入定格。
           切换必须原子：主视频回 seek 有解码倒带停顿，若先归位缩放再等
           seek，画面会闪一帧「缩小的推镜末帧」＝卡顿感。预载停靠视频
           已解码待命时，可见性交换与缩放归位在同一渲染帧提交，单帧硬切。 */
        settled = true;
        const resetScales = () => {
          setScale(layers.figure, 1);
          setScale(layers.bgInner, 1);
          setScale(layers.bgOuter, 1);
          for (const el of [layers.ripple, layers.sparks, layers.stars]) {
            setScale(el, 1);
          }
        };
        if (settle && settleReady) {
          if (canvasMode) {
            /* canvas 模式：可见层是 canvas，原子切换 = 同一次 tick 内画
               停靠帧 + 定格补偿写 canvas（单帧硬切，不露中间状态） */
            drawFrame(settle);
            if (canvas) {
              canvas.style.scale = String(SETTLE_SCALE);
              canvas.style.translate = `-50% ${SETTLE_TRANSLATE_Y}%`;
            }
          } else {
            settle.classList.add("pl-settle-on");
          }
          resetScales();
          video.pause();
          video.style.visibility = "hidden";
          return;
        }
        /* 兜底：预载未就绪（极端弱网/解码慢）——保持推镜末帧不动，主
           视频 seek 完成后再套补偿并切换，不露中间状态。 */
        video.pause();
        /* canvas 模式的定格补偿写呈现 canvas 而非隐藏解码源 */
        const applySettle = () => {
          if (canvasMode) {
            drawFrame(video);
            if (canvas) {
              canvas.style.scale = String(SETTLE_SCALE);
              canvas.style.translate = `-50% ${SETTLE_TRANSLATE_Y}%`;
            }
            return;
          }
          video.style.scale = String(SETTLE_SCALE);
          video.style.translate = `-50% ${SETTLE_TRANSLATE_Y}%`;
        };
        if (Math.abs(video.currentTime - SETTLE_AT) <= 0.05) {
          resetScales();
          applySettle();
          return;
        }
        const onSeeked = () => {
          video.removeEventListener("seeked", onSeeked);
          if (cancelled) return;
          resetScales();
          applySettle();
        };
        video.addEventListener("seeked", onSeeked);
        video.currentTime = SETTLE_AT;
        return;
      }
      /* sb=烘焙推镜（背景内层/光圈/星光），S=画框过扫描（figure 外层与
         背景外层）——脚部贴地滑向界面边缘。 */
      const sb = pushScale(t);
      const s = 1 + OVERSCAN_K * (sb - 1);
      setScale(layers.figure, s);
      /* sb 与人物烘焙推镜完全一致，不能再乘 0.94：较慢的背景会让平台
         相对脚部向下偏移，视觉上就是人物逐渐陷入地下。 */
      setScale(layers.bgInner, sb);
      setScale(layers.bgOuter, s);
      for (const el of [layers.ripple, layers.sparks, layers.stars]) {
        setScale(el, sb);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      if (hasVFC) video.cancelVideoFrameCallback(vfcId);
      video.style.scale = "";
      video.style.translate = "";
      video.style.visibility = "";
      if (canvas) {
        canvas.style.scale = "";
        canvas.style.translate = "";
      }
      if (settle) settle.classList.remove("pl-settle-on");
      for (const el of Object.values(layers)) {
        if (el) el.style.scale = "";
      }
    };
    /* src 进依赖：切星球（蓝漠/赤焰/澄光换光效变体视频）时旧的定格循环
       已 return 终止，src 变更必须重开一轮推镜循环，人物才重新进场；
       canvasMode/drawFrame 挂载后恒定，不会触发重跑 */
  }, [mode, effectiveSrc, drawFrame, canvasMode]);

  return (
    <>
      {/* 静态原图层：视频没起来时兜底（与女生 .planet-char-stand 同类） */}
      <span
        aria-hidden
        className="planet-char-stand"
        style={{
          backgroundImage: `url(${fallbackSrc})`,
          visibility: mode === "video" ? "hidden" : "visible",
        }}
      />
      <video
        ref={videoRef}
        src={effectiveSrc}
        muted
        playsInline
        disablePictureInPicture
        preload="auto"
        aria-hidden
        className={canvasMode ? "planet-char-video-src" : "planet-char-video"}
        style={{ visibility: mode === "png" ? "hidden" : "visible" }}
        {...TAKEOVER_ATTRS}
      />
      {/* 终帧停靠视频：同源第二解码器，提前 seek 到立正帧暂停待命（几何
          复用 .planet-char-video，定格补偿与显隐见 CSS .planet-char-video-settle；
          canvas 模式下几何由 canvas 承担，本元素只做解码源） */}
      <video
        ref={settleRef}
        src={effectiveSrc}
        muted
        playsInline
        disablePictureInPicture
        preload="auto"
        aria-hidden
        className={
          canvasMode
            ? "planet-char-video-src"
            : "planet-char-video planet-char-video-settle"
        }
        {...TAKEOVER_ATTRS}
      />
      {/* 呈现 canvas（仅触屏设备挂载）：吃 .planet-char-video 的画框几何
          与滤镜，逐帧 drawImage 解码源——规避浏览器原生播放器接管（见
          canvasModeRef 注释）；桌面不挂载，直渲染 <video> */}
      {canvasMode && (
        <canvas
          ref={canvasRef}
          width={720}
          height={1280}
          aria-hidden
          className="planet-char-video"
          style={{ visibility: mode === "png" ? "hidden" : "visible" }}
        />
      )}
    </>
  );
}
