/** @vitest-environment jsdom */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { MoodSelectScreen } from "./MoodSelectScreen";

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

test("星尘粒子光效仅在选中人物身上出现，刚进入和未选中人物没有", async () => {
  const user = userEvent.setup();
  const { container } = render(<MoodSelectScreen onConfirm={vi.fn()} />);

  expect(container.querySelector(".gender-godray")).not.toBeNull();

  const boy = screen.getByRole("button", { name: "男生" });
  const girl = screen.getByRole("button", { name: "女生" });

  // 刚进入：男女身上均无星尘粒子光效
  expect(boy.querySelectorAll(".gender-stardust").length).toBe(0);
  expect(girl.querySelectorAll(".gender-stardust").length).toBe(0);

  // 选中男生：仅男生出现双层青蓝星尘与脚下光池，女生没有
  await user.click(boy);
  expect(boy.querySelectorAll(".gender-stardust-boy").length).toBe(2);
  expect(boy.querySelector(".gender-ground-glow")).not.toBeNull();
  expect(girl.querySelectorAll(".gender-stardust").length).toBe(0);
  expect(girl.querySelector(".gender-ground-glow")).toBeNull();

  // 切换选中女生：仅女生出现双层紫粉星尘与脚下光池，男生消失
  await user.click(girl);
  expect(boy.querySelectorAll(".gender-stardust").length).toBe(0);
  expect(boy.querySelector(".gender-ground-glow")).toBeNull();
  expect(girl.querySelectorAll(".gender-stardust-girl").length).toBe(2);
  expect(girl.querySelector(".gender-ground-glow")).not.toBeNull();
});
