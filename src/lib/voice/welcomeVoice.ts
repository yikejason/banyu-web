import type { DollFamily } from "@/lib/doll/dolls";

/* 星球页欢迎语（2026-12-08 用户需求「进入星球页播放厚重背景人声：
   欢迎进入——澄光心境」；试听 Kokoro 版本后用户要求回到最初这版声音）。
   音源：Google Translate TTS 生成的 4 段人声（public/audio/welcome/），
   两段素材分开调度，留白时长精确可控；厚重感由 WebAudio 实时链路加工：
   ① playbackRate 0.85：节奏放缓同时音调变低沉
   ② lowshelf +6dB@160Hz：低频加厚
   ③ 程序化大空间混响：指数衰减噪声 IR（2.6s，立体声去相关）+ 湿声低通 3.5k
   ④ 总音量 0.38：压低不炸耳朵 */

const PART1_URL = "/audio/welcome/enter.mp3"; // 「欢迎进入」
const PART2_URLS: Record<DollFamily, string> = {
  gold: "/audio/welcome/gold.mp3", // 「澄光心境」
  blue: "/audio/welcome/blue.mp3", // 「蓝漠心境」
  red: "/audio/welcome/red.mp3", // 「赤焰心境」
};

/* 断句留白（秒）：用户敲定「欢迎进入——(留白停顿)澄光心境」 */
const PAUSE_SECONDS = 0.55;
/* 播放速率：0.85x 同时实现节奏放缓与音调下沉 */
const PLAYBACK_RATE = 0.85;
/* 总音量（压低）与干/湿配比 */
const MASTER_GAIN = 0.38;
const DRY_GAIN = 0.8;
const WET_GAIN = 0.45;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let convolver: ConvolverNode | null = null;
const bufferCache = new Map<string, AudioBuffer>();

function getCtx(): AudioContext {
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = MASTER_GAIN;
    master.connect(ctx.destination);
    convolver = ctx.createConvolver();
    convolver.buffer = makeImpulseResponse(ctx);
  }
  return ctx;
}

/* 程序化大空间脉冲响应：立体声去相关的指数衰减噪声（尾音偏长=空间大），
   无需携带任何音频资产 */
function makeImpulseResponse(audio: AudioContext): AudioBuffer {
  const seconds = 2.6;
  const rate = audio.sampleRate;
  const length = Math.floor(rate * seconds);
  const ir = audio.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = ir.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const t = i / length;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.8);
    }
  }
  return ir;
}

async function fetchBuffer(audio: AudioContext, url: string): Promise<AudioBuffer | null> {
  const cached = bufferCache.get(url);
  if (cached) return cached;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const raw = await res.arrayBuffer();
    const buffer = await audio.decodeAudioData(raw);
    bufferCache.set(url, buffer);
    return buffer;
  } catch {
    return null; // 素材缺失/解码失败静默降级，绝不能影响页面
  }
}

/**
 * 播放「欢迎进入——(留白)XX心境」。返回取消函数（停止未播完的源、
 * 移除手势重试监听）；切换星球/卸载时调用，避免两段欢迎语叠音。
 */
export function playWelcomeVoice(family: DollFamily): () => void {
  const audio = getCtx();
  let stopped = false;
  const sources: AudioBufferSourceNode[] = [];
  let disposeRetry = () => {};

  const schedule = (part1: AudioBuffer, part2: AudioBuffer) => {
    // 干/湿双路：干路原声，湿路过大空间混响（低通 3.5k 让尾音暗下来）
    const input = audio.createGain();
    const shelf = audio.createBiquadFilter();
    shelf.type = "lowshelf";
    shelf.frequency.value = 160;
    shelf.gain.value = 6;
    const dry = audio.createGain();
    dry.gain.value = DRY_GAIN;
    const wet = audio.createGain();
    wet.gain.value = WET_GAIN;
    const damp = audio.createBiquadFilter();
    damp.type = "lowpass";
    damp.frequency.value = 3500;

    input.connect(shelf);
    shelf.connect(dry);
    dry.connect(master!);
    shelf.connect(wet);
    wet.connect(damp);
    damp.connect(convolver!);
    convolver!.connect(master!);

    const t0 = audio.currentTime + 0.06;
    const s1 = audio.createBufferSource();
    s1.buffer = part1;
    s1.playbackRate.value = PLAYBACK_RATE;
    s1.connect(input);
    s1.start(t0);
    sources.push(s1);

    // 留白停顿后报心境名（断句：欢迎进入 ——(留白) XX心境）
    const s2 = audio.createBufferSource();
    s2.buffer = part2;
    s2.playbackRate.value = PLAYBACK_RATE;
    s2.connect(input);
    s2.start(t0 + part1.duration / PLAYBACK_RATE + PAUSE_SECONDS);
    sources.push(s2);

    // 播完拆链（最晚的结束时刻 = s2 起点 + 时长）
    const stopAt = (t0 + part1.duration / PLAYBACK_RATE + PAUSE_SECONDS + part2.duration / PLAYBACK_RATE - audio.currentTime + 0.3) * 1000;
    window.setTimeout(() => {
      input.disconnect();
      dry.disconnect();
      wet.disconnect();
      damp.disconnect();
      convolver!.disconnect();
      convolver!.connect(master!);
    }, Math.max(stopAt, 0));
  };

  const start = async () => {
    const [part1, part2] = await Promise.all([
      fetchBuffer(audio, PART1_URL),
      fetchBuffer(audio, PART2_URLS[family]),
    ]);
    if (stopped || !part1 || !part2) return;
    schedule(part1, part2);
  };

  void (async () => {
    if (audio.state === "suspended") await audio.resume().catch(() => {});
    if (stopped) return;
    if (audio.state !== "running") {
      // 自动播放策略拦住时：等一次用户手势再播（进星球页前置点击链通常已解锁）
      const kick = () => {
        window.removeEventListener("pointerdown", kick);
        window.removeEventListener("keydown", kick);
        void start();
      };
      window.addEventListener("pointerdown", kick);
      window.addEventListener("keydown", kick);
      disposeRetry = () => {
        window.removeEventListener("pointerdown", kick);
        window.removeEventListener("keydown", kick);
      };
      return;
    }
    await start();
  })();

  return () => {
    stopped = true;
    disposeRetry();
    for (const s of sources) {
      try {
        s.stop();
      } catch {
        /* 尚未 start 的源 stop 会抛，忽略 */
      }
    }
    sources.length = 0;
  };
}
