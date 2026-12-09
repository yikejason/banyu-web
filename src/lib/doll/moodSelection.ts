import { isDollId, setDoll, type DollId } from "@/lib/doll/dolls";

/* 心境选择记录与「1 次选定 + 1 次切换 → 24 小时冷却 → 整轮重置」状态机
   （纯前端本地实现；数据结构对齐 currentMood / selectTime / remainingSwitches，
   后续接入后端时可在此模块内扩展同步与服务端时间校验，上层页面无需改动） */

export const MOOD_SELECTION_KEY = "banyu-mood-selection";
export const MOOD_COOLDOWN_MS = 24 * 60 * 60 * 1000;

/* 调试开关（2026-12-09 用户「测试调试期间关掉24小时重置，做一个开关」）：
   开启后冷却期被合成为可自由切换（can_switch、不锁定），心境可无限次切换，
   能量球恒为满值；关闭（重新开启 24h 重置模式）时清空自由期间的记录，
   回到全新未选定状态重新走「1 次选定 + 1 次切换」（见 setMoodCooldownDisabled）。
   状态存 localStorage，UI 开关在选择页始终渲染（2026-12-09 用户
   「始终显示」，含生产构建；见 CooldownDebugToggle） */
export const MOOD_COOLDOWN_DISABLED_KEY = "banyu-mood-cooldown-disabled";

export function isMoodCooldownDisabled(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(MOOD_COOLDOWN_DISABLED_KEY) === "1";
}

export function setMoodCooldownDisabled(disabled: boolean) {
  if (typeof window === "undefined") return;
  if (disabled) {
    localStorage.setItem(MOOD_COOLDOWN_DISABLED_KEY, "1");
    return;
  }
  localStorage.removeItem(MOOD_COOLDOWN_DISABLED_KEY);
  // 重新开启 24h 重置模式（2026-12-09 用户「开启重置模式时应该让我
  // 选择一次，再给一次切换机会，而不是默认已选过只给切换」）：
  // 自由模式期间的选择一律不计入本轮——清空记录回到全新未选定状态，
  // 由用户重新做第 1 次选定（initial_pick），之后仍保留 1 次切换机会
  localStorage.removeItem(MOOD_SELECTION_KEY);
}

export interface MoodSelectionRecord {
  currentMood: DollId;
  selectTime: number;
  /** 本轮剩余切换到其他心境的机会：1 = 第 1 次选定后保留 1 次切换机会；0 = 已用完机会进入 24h 冷却 */
  remainingSwitches: 0 | 1;
}

export type MoodPhase = "fresh" | "can_switch" | "cooldown" | "reset_ready";

export interface MoodCooldownStatus {
  phase: MoodPhase;
  record: MoodSelectionRecord | null;
  /** 仅在用完切换机会且未满 24 小时（cooldown）时为 true */
  locked: boolean;
  /** 本轮当前剩余的额外切换机会（cooldown 为 0；fresh/reset_ready 新选定后恢复为 1；can_switch 为 1） */
  remainingSwitches: 0 | 1;
  remainingMs: number;
  unlockAt: number | null;
}

export type CommitMoodAction = "initial_pick" | "switch_locked" | "keep";

export type CommitMoodResult =
  | { ok: true; record: MoodSelectionRecord; action: CommitMoodAction }
  | { ok: false; reason: "cooldown"; status: MoodCooldownStatus };

export function getMoodSelection(): MoodSelectionRecord | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(MOOD_SELECTION_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<MoodSelectionRecord> | null;
    if (
      parsed &&
      isDollId(parsed.currentMood) &&
      typeof parsed.selectTime === "number" &&
      Number.isFinite(parsed.selectTime) &&
      parsed.selectTime > 0
    ) {
      // 向下兼容旧版仅保存 currentMood/selectTime 的本地记录：默认保留 1 次切换机会
      const remainingSwitches: 0 | 1 = parsed.remainingSwitches === 0 ? 0 : 1;
      return {
        currentMood: parsed.currentMood,
        selectTime: parsed.selectTime,
        remainingSwitches,
      };
    }
  } catch {
    // 本地记录损坏时静默回退为未选择状态
  }
  return null;
}

export function saveMoodSelection(
  mood: DollId,
  now: number = Date.now(),
  remainingSwitches: 0 | 1 = 1,
): MoodSelectionRecord {
  const record: MoodSelectionRecord = {
    currentMood: mood,
    selectTime: now,
    remainingSwitches,
  };
  if (typeof window !== "undefined") {
    localStorage.setItem(MOOD_SELECTION_KEY, JSON.stringify(record));
  }
  // 同步写入既有键，确保星球页等读取 getDoll()/getDollFamily() 的地方保持一致
  setDoll(mood);
  return record;
}

export function getMoodCooldownStatus(now: number = Date.now()): MoodCooldownStatus {
  const record = getMoodSelection();
  if (!record) {
    return {
      phase: "fresh",
      record: null,
      locked: false,
      remainingSwitches: 1,
      remainingMs: 0,
      unlockAt: null,
    };
  }

  // 第 1 次选定后：仍保留 1 次切换到其他心境的机会，尚未进入 24h 冷却
  if (record.remainingSwitches === 1) {
    return {
      phase: "can_switch",
      record,
      locked: false,
      remainingSwitches: 1,
      remainingMs: 0,
      unlockAt: null,
    };
  }

  // 第 2 次切换已用完：从该次切换时间戳起计算 24 小时冷却
  const unlockAt = record.selectTime + MOOD_COOLDOWN_MS;
  const elapsed = now - record.selectTime;
  // 调试开关开启：跳过冷却锁定（合成可切换状态；关闭开关后冷却照旧恢复）
  if (isMoodCooldownDisabled()) {
    return {
      phase: "can_switch",
      record,
      locked: false,
      remainingSwitches: record.remainingSwitches,
      remainingMs: 0,
      unlockAt,
    };
  }
  if (elapsed >= MOOD_COOLDOWN_MS) {
    return {
      phase: "reset_ready",
      record,
      locked: false,
      remainingSwitches: 1,
      remainingMs: 0,
      unlockAt,
    };
  }

  return {
    phase: "cooldown",
    record,
    locked: true,
    remainingSwitches: 0,
    remainingMs: Math.max(1, unlockAt - now),
    unlockAt,
  };
}

/* 冷却期内（第 2 次切换已用完且未满 24h）锁定「非当前心境」的其他选项；当前心境仍可确认进入 */
export function isMoodOptionLocked(
  mood: DollId,
  status: MoodCooldownStatus,
): boolean {
  return status.locked && status.record !== null && status.record.currentMood !== mood;
}

/* ⚠ 速览预览功能（2026-12-09 用户「选择页加开关：一分钟速览星球变化，
   关闭即回到 24h 模式，方便后期随时去掉」）：
   仅 24h 重置模式下可开启；开启后蓄能进度按 60 秒循环播放（每 10s 进一格），
   调试开关开启（自由切换）时不生效。状态存 localStorage（banyu-mood-charge-preview），
   UI 开关在选择页 CooldownDebugToggle 内（始终渲染，含生产构建）。
   后期下线本功能：删除本段 + CooldownDebugToggle 里的速览按钮即可 */
export const MOOD_CHARGE_PREVIEW_KEY = "banyu-mood-charge-preview";
export const MOOD_CHARGE_PREVIEW_MS = 60_000;
export function isMoodChargePreviewEnabled(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(MOOD_CHARGE_PREVIEW_KEY) === "1";
}
export function setMoodChargePreviewEnabled(enabled: boolean) {
  if (typeof window === "undefined") return;
  if (enabled) {
    localStorage.setItem(MOOD_CHARGE_PREVIEW_KEY, "1");
  } else {
    localStorage.removeItem(MOOD_CHARGE_PREVIEW_KEY);
  }
}
export function getMoodChargePreviewMs(): number | null {
  return isMoodChargePreviewEnabled() ? MOOD_CHARGE_PREVIEW_MS : null;
}

/* 心境蓄能进度（2026-12-09 用户「能量球做成动态蓄能效果，进度 24 小时
   慢慢填满；初始为空，24 小时后满值」）：自本轮 selectTime 起 24 小时
   线性蓄满，返回 0~1；无记录返回 0（空罐）。
   调试开关开启（可随时自由切换）时恒为满值——只有开关关闭、处于真实
   蓄能期间，球才随时间慢慢填充（2026-12-09 用户补充）。
   速览预览开启（且处于 24h 重置模式）时按 60 秒循环播放 6 个球 */
export function getMoodChargeProgress(now: number = Date.now()): number {
  const record = getMoodSelection();
  if (!record) return 0;
  if (isMoodCooldownDisabled()) return 1;
  if (isMoodChargePreviewEnabled()) {
    // 速览：从本轮 selectTime 起每 60s 循环走一遍 6 个球（每 10s 进一格）
    return ((now - record.selectTime) % MOOD_CHARGE_PREVIEW_MS) / MOOD_CHARGE_PREVIEW_MS;
  }
  return Math.min(Math.max((now - record.selectTime) / MOOD_COOLDOWN_MS, 0), 1);
}

/* 提交心境选择：
   1. fresh / reset_ready（首次或 24h 冷却结束整轮重置）：
      记为本轮第 1 次选定，保存 remainingSwitches = 1（保留 1 次额外切换机会）
   2. can_switch（第 1 次选定后，剩 1 次切换机会）：
      - 仍选当前心境 → 直接返回当前心境，不消耗切换机会
      - 切换为其他心境 → 消耗最后 1 次机会，保存 remainingSwitches = 0，从此刻起锁死 24h
   3. cooldown（24h 冷却期内）：
      - 尝试切换其他心境 → 拒绝
      - 确认当前心境 → 放行，保持原记录与 selectTime 不重置冷却 */
export function commitMoodSelection(
  mood: DollId,
  now: number = Date.now(),
): CommitMoodResult {
  const status = getMoodCooldownStatus(now);

  if (status.phase === "cooldown") {
    if (isMoodOptionLocked(mood, status)) {
      return { ok: false, reason: "cooldown", status };
    }
    const existing = status.record!;
    setDoll(existing.currentMood);
    return { ok: true, record: existing, action: "keep" };
  }

  if (status.phase === "can_switch" && status.record) {
    if (mood === status.record.currentMood) {
      setDoll(status.record.currentMood);
      return { ok: true, record: status.record, action: "keep" };
    }
    const record = saveMoodSelection(mood, now, 0);
    return { ok: true, record, action: "switch_locked" };
  }

  // fresh 或 reset_ready：新一轮第 1 次主动选定，保留 1 次额外切换机会
  const record = saveMoodSelection(mood, now, 1);
  return { ok: true, record, action: "initial_pick" };
}

export function formatRemainingCooldown(remainingMs: number): string {
  if (remainingMs <= 0) return "";
  const totalMinutes = Math.ceil(remainingMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0 && minutes > 0) return `${hours} 小时 ${minutes} 分钟`;
  if (hours > 0) return `${hours} 小时`;
  return `${minutes} 分钟`;
}
