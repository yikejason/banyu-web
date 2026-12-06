// dev 启动前写 public/version.json（DeployVersionCheck 在 dev 下轮询它做旧页刷新）。
// 每次启动盖一个新时间戳 = 「新版本」，旧标签页恢复时能比对出差异自动 reload。
// 生产不发这个文件：deploy.sh 注入 NEXT_PUBLIC_DEPLOY_V 并自己生成 out/version.json。
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "public");
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, "version.json"), JSON.stringify({ v: Date.now() }));
