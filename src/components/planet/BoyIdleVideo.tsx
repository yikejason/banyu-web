"use client";

import { useCallback, useEffect, useRef, useState, type HTMLAttributes } from "react";

/* 视频只播放推近段。站姿图提前加载，待舞台回到原位时显示。 */
/* 首帧看门狗：超时仍没起播就当视频不可用，回退静态原图 */
const FIRST_FRAME_TIMEOUT = 3000;

/* 视频「原生播放器接管」抑制属性兜底（2026-12-16 手机截图问题）：个别
   内核对隐藏视频仍弹接管条，X5/QQ、UC 等国产内核认这些私有属性——
   桌面浏览器按未知属性透传，无任何副作用 */
const TAKEOVER_ATTRS = {
  "webkit-playsinline": "",
  "x5-playsinline": "true",
  "x5-video-player-type": "h5-page",
  "x-webkit-airplay": "deny",
} as unknown as HTMLAttributes<HTMLVideoElement>;

export type BoyVideoState = "idle" | "video" | "fallback";

type Props = {
  fallbackSrc: string;
  restSrc: string;
  atRest: boolean;
  src: string;
  onState?: (state: BoyVideoState) => void;
};

export default function BoyIdleVideo({
  fallbackSrc,
  restSrc,
  atRest,
  /* v 参数破缓存：素材重编码后同名覆盖，避免浏览器拿旧视频 */
  src,
  onState,
}: Props) {
  /* loading=起播前静态占位；png=视频不可用回退；video=已验证透明通道的人物视频 */
  const [mode, setMode] = useState<"loading" | "png" | "video">("loading");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  /* 回调走 ref：effect 只随 src 跑一次，不因父组件重渲染重启视频 */
  const onStateRef = useRef(onState);
  useEffect(() => {
    onStateRef.current = onState;
  });

  /* 触屏浏览器可能接管可见视频，使用透明解码源和 canvas 呈现。 */
  const [canvasMode] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(pointer: coarse)").matches,
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  /* 把视频当前已解码帧画到呈现 canvas（仅 canvas 模式；桌面直渲染不
     经过这里）。源片 640x1400 与 canvas 位图 1:1，无重采样 */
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

    // 忽略上一次播放在卸载之后触发的错误。
    const fallback = () => {
      if (released) return;
      released = true;
      video.pause();
      setMode("png");
      onStateRef.current?.("fallback");
    };
    const onPlaying = () => {
      if (released || playing) return;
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
    };
  }, [src, drawFrame]);

  // 触屏设备只在解码出新帧时重绘。
  useEffect(() => {
    if (mode !== "video") return;
    const video = videoRef.current;
    if (!video) return;
    if (atRest) {
      video.pause();
      return;
    }
    if (!canvasMode) return;
    const useVideoFrames = typeof video.requestVideoFrameCallback === "function";
    let handle = 0;
    const paint = () => {
      drawFrame(video);
      if (video.ended) return;
      handle = useVideoFrames
        ? video.requestVideoFrameCallback(paint)
        : requestAnimationFrame(paint);
    };
    paint();
    video.addEventListener("ended", paint);
    return () => {
      video.removeEventListener("ended", paint);
      if (useVideoFrames) video.cancelVideoFrameCallback(handle);
      else cancelAnimationFrame(handle);
    };
  }, [mode, canvasMode, drawFrame, atRest]);

  return (
    <>
      <span
        aria-hidden
        className="planet-char-stand"
        style={{
          backgroundImage: `url(${restSrc})`,
          visibility: atRest && mode === "video" ? "visible" : "hidden",
        }}
      />
      <span
        aria-hidden
        className="planet-char-stand"
        style={{
          backgroundImage: `url(${mode === "png" ? fallbackSrc : "/videos/boy-entry.png?v=10"})`,
          visibility: mode === "video" ? "hidden" : "visible",
        }}
      />
      <video
        ref={videoRef}
        src={src}
        muted
        playsInline
        disablePictureInPicture
        preload="auto"
        aria-hidden
        className={canvasMode ? "planet-char-video-src" : "planet-char-video"}
        style={{ opacity: mode === "video" && !canvasMode && !atRest ? 1 : 0 }}
        {...TAKEOVER_ATTRS}
      />
      {canvasMode && (
        <canvas
          ref={canvasRef}
          width={640}
          height={1400}
          aria-hidden
          className="planet-char-video"
          style={{ visibility: mode === "video" && !atRest ? "visible" : "hidden" }}
        />
      )}
    </>
  );
}
