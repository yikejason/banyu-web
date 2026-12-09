export type DollId = "liujin" | "feiyan" | "jingchuan";

/* 星球三色系（2026-12-08 用户「选择哪个星球，脚下光环和身上能量轮廓就是
   对应颜色」）：澄光=金橙 / 蓝漠=蓝 / 赤焰=红。星球页 mood-* 类、
   脚下光环、身上能量轮廓（填充/光带/描边）都按这个 family 走 */
export type DollFamily = "gold" | "blue" | "red";

export const DOLL_OPTIONS: {
  id: DollId;
  label: string;
  hint: string;
  src: string;
  ring: string;
  family: DollFamily;
}[] = [
    { id: "liujin", label: "澄光", hint: "（常态）", src: "/dolls/chengguang.png", ring: "#f6c86a", family: "gold" },
    { id: "feiyan", label: "蓝漠", hint: "（忧伤）", src: "/dolls/lanmo.png", ring: "#7ec8ff", family: "blue" },
    { id: "jingchuan", label: "赤焰", hint: "（愤怒）", src: "/dolls/chiyan.png", ring: "#ff8fa6", family: "red" },
  ];

const KEY = "banyu-doll";
const SELECTION_KEY = "banyu-mood-selection";

export function isDollId(value: unknown): value is DollId {
  return typeof value === "string" && DOLL_OPTIONS.some((doll) => doll.id === value);
}

export function getDoll(): DollId | null {
  if (typeof window === "undefined") return null;
  const rawSelection = localStorage.getItem(SELECTION_KEY);
  if (rawSelection) {
    try {
      const parsed = JSON.parse(rawSelection) as { currentMood?: unknown } | null;
      if (parsed && isDollId(parsed.currentMood)) return parsed.currentMood;
    } catch {
      // 忽略损坏数据，回退读取旧键
    }
  }
  const value = localStorage.getItem(KEY);
  return isDollId(value) ? value : null;
}

export function setDoll(id: DollId) {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEY, id);
}

export function dollById(id: DollId) {
  return DOLL_OPTIONS.find((doll) => doll.id === id)!;
}

/* 按三色系取对应星球（澄光=gold/蓝漠=blue/赤焰=red），用于标题下能量球等场景 */
export function dollIdByFamily(family: DollFamily): DollId {
  return DOLL_OPTIONS.find((doll) => doll.family === family)!.id;
}

/* 当前所选星球的三色系；SSR/未选择时返回 null（调用方自行回退） */
export function getDollFamily(): DollFamily | null {
  const id = getDoll();
  return id ? dollById(id).family : null;
}
