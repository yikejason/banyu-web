/** @vitest-environment jsdom */
import { beforeEach, describe, expect, test } from "vitest";
import { getDoll, getDollFamily } from "./dolls";
import {
  MOOD_COOLDOWN_DISABLED_KEY,
  MOOD_COOLDOWN_MS,
  MOOD_SELECTION_KEY,
  commitMoodSelection,
  formatRemainingCooldown,
  getMoodChargeProgress,
  getMoodCooldownStatus,
  getMoodSelection,
  isMoodOptionLocked,
  saveMoodSelection,
  setMoodCooldownDisabled,
} from "./moodSelection";

beforeEach(() => {
  localStorage.clear();
});

describe("moodSelection 1次选定 + 1次切换 → 24h冷却 → 整轮重置", () => {
  test("第 1 次选定后锁定当前心境，并保留 1 次切换其他心境的机会", () => {
    const t0 = 1_700_000_000_000;
    const first = commitMoodSelection("liujin", t0);

    expect(first.ok).toBe(true);
    if (first.ok) {
      expect(first.action).toBe("initial_pick");
      expect(first.record).toEqual({
        currentMood: "liujin",
        selectTime: t0,
        remainingSwitches: 1,
      });
    }
    expect(getDoll()).toBe("liujin");
    expect(getDollFamily()).toBe("gold");

    const status = getMoodCooldownStatus(t0 + 10_000);
    expect(status.phase).toBe("can_switch");
    expect(status.locked).toBe(false);
    expect(status.remainingSwitches).toBe(1);
    expect(isMoodOptionLocked("feiyan", status)).toBe(false);
    expect(isMoodOptionLocked("jingchuan", status)).toBe(false);

    // 返回再次确认同一心境，不消耗这 1 次切换到其他心境的机会
    const kept = commitMoodSelection("liujin", t0 + 30_000);
    expect(kept.ok).toBe(true);
    if (kept.ok) {
      expect(kept.action).toBe("keep");
      expect(kept.record.remainingSwitches).toBe(1);
      expect(kept.record.selectTime).toBe(t0);
    }
  });

  test("使用最后 1 次机会切换到其他心境后，立即进入 24 小时冷却期且不可再更换", () => {
    const t0 = 1_700_000_000_000;
    commitMoodSelection("liujin", t0);

    // 第 2 次：把补救机会用掉（切赤焰）→ 立即锁死 24h
    const tSwitch = t0 + 60_000;
    const switched = commitMoodSelection("jingchuan", tSwitch);
    expect(switched.ok).toBe(true);
    if (switched.ok) {
      expect(switched.action).toBe("switch_locked");
      expect(switched.record).toEqual({
        currentMood: "jingchuan",
        selectTime: tSwitch,
        remainingSwitches: 0,
      });
    }
    expect(getDollFamily()).toBe("red");

    // 冷却期内（满 24h 前 1 秒）其他两个心境全部锁死
    const status = getMoodCooldownStatus(tSwitch + MOOD_COOLDOWN_MS - 1_000);
    expect(status.phase).toBe("cooldown");
    expect(status.locked).toBe(true);
    expect(status.remainingSwitches).toBe(0);
    expect(status.remainingMs).toBe(1_000);
    expect(isMoodOptionLocked("jingchuan", status)).toBe(false);
    expect(isMoodOptionLocked("liujin", status)).toBe(true);
    expect(isMoodOptionLocked("feiyan", status)).toBe(true);

    // 冷却期内尝试再切换被拒绝
    const rejected = commitMoodSelection("feiyan", tSwitch + 120_000);
    expect(rejected.ok).toBe(false);
    expect(getMoodSelection()).toEqual({
      currentMood: "jingchuan",
      selectTime: tSwitch,
      remainingSwitches: 0,
    });

    // 冷却期内仅确认当前心境放行，且不重置冷却起点
    const kept = commitMoodSelection("jingchuan", tSwitch + 180_000);
    expect(kept.ok).toBe(true);
    if (kept.ok) {
      expect(kept.action).toBe("keep");
      expect(kept.record.selectTime).toBe(tSwitch);
      expect(kept.record.remainingSwitches).toBe(0);
    }
  });

  test("24 小时冷却结束后整轮重置，重新恢复 1 次选定 + 1 次额外切换机会", () => {
    const t0 = 1_700_000_000_000;
    commitMoodSelection("liujin", t0);
    const tSwitch = t0 + 10_000;
    commitMoodSelection("jingchuan", tSwitch);

    // 刚好满 24 小时：整轮重置
    const tReset = tSwitch + MOOD_COOLDOWN_MS;
    const readyStatus = getMoodCooldownStatus(tReset);
    expect(readyStatus.phase).toBe("reset_ready");
    expect(readyStatus.locked).toBe(false);
    expect(readyStatus.remainingSwitches).toBe(1);
    expect(isMoodOptionLocked("liujin", readyStatus)).toBe(false);
    expect(isMoodOptionLocked("feiyan", readyStatus)).toBe(false);

    // 新一轮第 1 次选定（蓝漠）：恢复 1 次额外切换机会
    const round2First = commitMoodSelection("feiyan", tReset + 5_000);
    expect(round2First.ok).toBe(true);
    if (round2First.ok) {
      expect(round2First.action).toBe("initial_pick");
      expect(round2First.record).toEqual({
        currentMood: "feiyan",
        selectTime: tReset + 5_000,
        remainingSwitches: 1,
      });
    }
    expect(getMoodCooldownStatus(tReset + 6_000).phase).toBe("can_switch");

    // 新一轮第 2 次切换（澄光）：再次进入新一轮 24h 冷却
    const round2Second = commitMoodSelection("liujin", tReset + 20_000);
    expect(round2Second.ok).toBe(true);
    if (round2Second.ok) {
      expect(round2Second.action).toBe("switch_locked");
      expect(round2Second.record.remainingSwitches).toBe(0);
    }
    expect(getMoodCooldownStatus(tReset + 21_000).phase).toBe("cooldown");
  });

  test("向下兼容旧版无 remainingSwitches 字段的记录及损坏数据容错", () => {
    localStorage.setItem(
      MOOD_SELECTION_KEY,
      JSON.stringify({ currentMood: "feiyan", selectTime: 1_700_000_000_000 }),
    );
    expect(getMoodSelection()).toEqual({
      currentMood: "feiyan",
      selectTime: 1_700_000_000_000,
      remainingSwitches: 1,
    });

    localStorage.setItem(MOOD_SELECTION_KEY, "{broken");
    expect(getMoodSelection()).toBeNull();

    saveMoodSelection("liujin", 1_700_000_000_000, 0);
    expect(getMoodSelection()?.remainingSwitches).toBe(0);
  });

  test("剩余冷却时长格式化", () => {
    expect(formatRemainingCooldown(0)).toBe("");
    expect(formatRemainingCooldown(30_000)).toBe("1 分钟");
    expect(formatRemainingCooldown(2 * 60 * 60 * 1000)).toBe("2 小时");
    expect(formatRemainingCooldown(23 * 60 * 60 * 1000 + 59 * 60 * 1000)).toBe(
      "23 小时 59 分钟",
    );
  });

  test("调试开关开启时跳过 24h 冷却（可自由切换），关闭后冷却照旧恢复", () => {
    const t0 = 1_700_000_000_000;
    saveMoodSelection("liujin", t0, 1);
    commitMoodSelection("feiyan", t0 + 60_000); // 用掉切换机会 → remainingSwitches 0

    // 开关关闭（默认）：进入冷却锁定
    const before = getMoodCooldownStatus(t0 + 120_000);
    expect(before.phase).toBe("cooldown");
    expect(before.locked).toBe(true);
    expect(isMoodOptionLocked("jingchuan", before)).toBe(true);

    // 开关开启：跳过冷却，合成可自由切换（记录原样保留）
    localStorage.setItem(MOOD_COOLDOWN_DISABLED_KEY, "1");
    const skipped = getMoodCooldownStatus(t0 + 120_000);
    expect(skipped.phase).toBe("can_switch");
    expect(skipped.locked).toBe(false);
    expect(skipped.record).toEqual(before.record);
    expect(isMoodOptionLocked("jingchuan", skipped)).toBe(false);

    // 开关关闭：冷却剩余时长照旧恢复
    localStorage.removeItem(MOOD_COOLDOWN_DISABLED_KEY);
    const resumed = getMoodCooldownStatus(t0 + 120_000);
    expect(resumed.phase).toBe("cooldown");
    expect(resumed.locked).toBe(true);
    expect(resumed.unlockAt).toBe(t0 + 60_000 + MOOD_COOLDOWN_MS);
  });

  test("蓄能进度：无记录为 0，随 24h 线性填满；调试开关开启时恒为满值", () => {
    const t0 = 1_700_000_000_000;

    // 无记录：空罐
    expect(getMoodChargeProgress(t0)).toBe(0);

    saveMoodSelection("liujin", t0, 1);

    // 刚选定：接近 0；未满 24h 按比例；满 24h：1（超时封顶）
    expect(getMoodChargeProgress(t0 + 1_000)).toBeCloseTo(1_000 / MOOD_COOLDOWN_MS, 6);
    expect(getMoodChargeProgress(t0 + MOOD_COOLDOWN_MS / 2)).toBeCloseTo(0.5, 6);
    expect(getMoodChargeProgress(t0 + MOOD_COOLDOWN_MS)).toBe(1);
    expect(getMoodChargeProgress(t0 + MOOD_COOLDOWN_MS * 2)).toBe(1);

    // 调试开关开启（可随时自由切换）：能量恒为满值，与时间无关
    localStorage.setItem(MOOD_COOLDOWN_DISABLED_KEY, "1");
    expect(getMoodChargeProgress(t0)).toBe(1);
    expect(getMoodChargeProgress(t0 + 1_000)).toBe(1);
    expect(getMoodChargeProgress(t0 + MOOD_COOLDOWN_MS * 5)).toBe(1);
  });

  test("关闭调试开关回到 24h 重置模式：清空自由期间记录，从第 1 次选定重新开始", () => {
    const t0 = 1_700_000_000_000;
    saveMoodSelection("liujin", t0, 1);
    commitMoodSelection("feiyan", t0 + 60_000); // 用掉切换 → remainingSwitches 0

    setMoodCooldownDisabled(true);
    setMoodCooldownDisabled(false);

    // 记录已清空：回到未选定状态（不默认沿用当前心境）
    const fresh = getMoodCooldownStatus(t0 + 61_000);
    expect(fresh.phase).toBe("fresh");
    expect(fresh.record).toBeNull();

    // 第 1 次选定：initial_pick，保留 1 次切换机会
    const first = commitMoodSelection("jingchuan", t0 + 62_000);
    expect(first.ok).toBe(true);
    if (first.ok) {
      expect(first.action).toBe("initial_pick");
      expect(first.record.remainingSwitches).toBe(1);
    }

    // 仍可用这 1 次切换：用完才进入冷却、其余置灰
    const second = commitMoodSelection("liujin", t0 + 63_000);
    expect(second.ok).toBe(true);
    if (second.ok) {
      expect(second.action).toBe("switch_locked");
      expect(second.record.remainingSwitches).toBe(0);
    }
    const cooldown = getMoodCooldownStatus(t0 + 64_000);
    expect(cooldown.phase).toBe("cooldown");
    expect(isMoodOptionLocked("jingchuan", cooldown)).toBe(true);
  });

  test("关闭调试开关时机会尚未用完同样清空记录，回到全新状态", () => {
    const t0 = 1_700_000_000_000;
    saveMoodSelection("liujin", t0, 1); // 自由模式前尚有 1 次切换
    setMoodCooldownDisabled(true);
    setMoodCooldownDisabled(false);

    const fresh = getMoodCooldownStatus(t0 + 60_000);
    expect(fresh.phase).toBe("fresh");
    expect(fresh.record).toBeNull();
  });
});
