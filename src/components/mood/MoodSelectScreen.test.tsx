/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { MoodSelectScreen } from "./MoodSelectScreen";

// 未开 vitest globals，auto-cleanup 不生效：显式清理，避免多个 render 的 DOM 串场
afterEach(cleanup);

test("确认选择 stays disabled until a gender is picked", async () => {
  const onConfirm = vi.fn();
  const user = userEvent.setup();
  render(<MoodSelectScreen onConfirm={onConfirm} />);

  expect(screen.getByRole("heading", { name: "命运让我们相遇" })).toBeTruthy();
  const confirm = screen.getByRole("button", { name: "确认选择" }) as HTMLButtonElement;
  expect(confirm.disabled).toBe(true);

  // 药丸行已移除，点人物选择男生
  await user.click(screen.getByRole("button", { name: "男生" }));
  expect(confirm.disabled).toBe(false);

  await user.click(screen.getByRole("button", { name: "确认选择" }));
  expect(onConfirm).toHaveBeenCalledWith("warm");
});

test("身上无光环，脚下涟漪结构完整且光效随选中切换", async () => {
  const user = userEvent.setup();
  const { container } = render(<MoodSelectScreen onConfirm={vi.fn()} />);

  expect(container.querySelector(".gender-godray")).not.toBeNull();

  const boy = screen.getByRole("button", { name: "男生" });
  const girl = screen.getByRole("button", { name: "女生" });

  // 身上的光环已整体移除：任何状态下都没有烘焙光晕层
  expect(boy.querySelector(".gender-char-glow")).toBeNull();
  expect(girl.querySelector(".gender-char-glow")).toBeNull();

  // 结构完整：两人各有一组涟漪光效（主涟漪 3 环 + 地面倒影 3 环），
  // 可见性由 .gender-fx 层的 CSS（.is-on → opacity 1）控制，DOM 常驻
  for (const btn of [boy, girl]) {
    expect(btn.querySelector(".gender-fx")).not.toBeNull();
    expect(
      btn.querySelectorAll(".gender-ripple:not(.gender-ripple-reflection) > i").length,
    ).toBe(3);
    expect(btn.querySelectorAll(".gender-ripple-reflection > i").length).toBe(3);
  }

  // 刚进入：无人选中（is-on 都为 false → .gender-fx opacity 0 → 无光效）
  expect(boy.classList.contains("is-on")).toBe(false);
  expect(girl.classList.contains("is-on")).toBe(false);

  // 选中男生：只有男生点亮（is-on → 涟漪淡入）
  await user.click(boy);
  expect(boy.classList.contains("is-on")).toBe(true);
  expect(girl.classList.contains("is-on")).toBe(false);

  // 切换选中女生：is-on 随点击切换 → 光效交叉过渡到女生
  await user.click(girl);
  expect(boy.classList.contains("is-on")).toBe(false);
  expect(girl.classList.contains("is-on")).toBe(true);
});
