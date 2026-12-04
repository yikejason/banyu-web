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

test("选中发光只在被点的人物身上，且随点击切换", async () => {
  const user = userEvent.setup();
  const { container } = render(<MoodSelectScreen onConfirm={vi.fn()} />);

  expect(container.querySelector(".gender-godray")).not.toBeNull();

  const boy = screen.getByRole("button", { name: "男生" });
  const girl = screen.getByRole("button", { name: "女生" });

  // 刚进入：无人处于选中发光态，也没有脚下光池
  expect(boy.classList.contains("is-on")).toBe(false);
  expect(girl.classList.contains("is-on")).toBe(false);
  expect(boy.querySelector(".gender-ground-glow")).toBeNull();
  expect(girl.querySelector(".gender-ground-glow")).toBeNull();

  // 选中男生：男生点亮（is-on → drop-shadow 轮廓发光）+ 脚下光池，女生没有
  await user.click(boy);
  expect(boy.classList.contains("is-on")).toBe(true);
  expect(girl.classList.contains("is-on")).toBe(false);
  expect(boy.querySelector(".gender-ground-glow")).not.toBeNull();
  expect(girl.querySelector(".gender-ground-glow")).toBeNull();

  // 切换选中女生：发光与光池随之切换到女生，男生熄灭
  await user.click(girl);
  expect(boy.classList.contains("is-on")).toBe(false);
  expect(girl.classList.contains("is-on")).toBe(true);
  expect(boy.querySelector(".gender-ground-glow")).toBeNull();
  expect(girl.querySelector(".gender-ground-glow")).not.toBeNull();
});
