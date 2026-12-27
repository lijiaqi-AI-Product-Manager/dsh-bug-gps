# 安装和升级 BugGPS 2.1.0

## 单独使用命令行

准备 Node.js 20 或更高版本、Git，以及本机安装的 Edge 或 Chrome。请在空目录安装固定版本，独立使用无需 DSH、pnpm 或模型账号。

```sh
npm install --ignore-scripts https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/releases/download/v2.1.0/dsh-bug-gps-2.1.0.tgz
npx --no-install buggps --version
npx --no-install buggps demo cart --run --lang zh-CN
npx --no-install buggps status --repo cart --id coupon --require-verified
```

也可以从 [GitHub Release](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/releases/tag/v2.1.0) 下载 `dsh-bug-gps-2.1.0.tgz` 和 `SHA256SUMS`。用 `Get-FileHash .\dsh-bug-gps-2.1.0.tgz -Algorithm SHA256` 或 `sha256sum dsh-bug-gps-2.1.0.tgz` 核对摘要，再运行 `npm install --ignore-scripts ./dsh-bug-gps-2.1.0.tgz`。npm 注册表独立发布。如需从注册表安装，先用 `npm view dsh-bug-gps@2.1.0 version` 确认准确版本可见，再使用 `npm install --ignore-scripts --save-exact dsh-bug-gps@2.1.0`。

示例只在新目录创建购物车，应用预设修改并独立复跑原代码。查看 `cart/.buggps/reports/coupon.html`。想自己修复时，运行 `npx --no-install buggps demo manual-cart`，按提示操作。再次运行请更换目录名。

## 接入 DSH

核对[宿主与 Node 版本表](host-compatibility.md)。Windows 无界面测试覆盖了 DSH 0.2.1-rc.5 和 0.3.0-rc.4。新宿主需要的 Node 版本高于独立 CLI 的下限。安装插件时将 pnpm ≥10 放在 PATH 中。下载上面的安装包，使用当前实例对应的 Profile 和文件绝对路径。

```sh
dsh plugin --profile headless add "/absolute/path/dsh-bug-gps-2.1.0.tgz"
dsh --profile headless --dump-config
```

确认配置层包含 `dsh-bug-gps` 后重启该实例，在可信项目调用 `buggps_status` 检查工具是否注册。Web 实例使用自己的 `web` Profile。桌面入口和内置版本需单独确认。状态摘要默认不向模型展示业务预期和观察值。需要完整内容且可共享时，同时提供 `case_id` 和 `include_details: true`。

## 从 2.0 迁移

保留用例、锁和运行文件。2.1 沿用 `buggps.oracle/v12`，旧版证据缺少可选的时序摘要仍然可读。若样本与通过结论矛盾，`inconsistent-trace` 会阻止作为当前验证通过。先保留现场，在可信代码上重新验证。使用 `status --attention --lang zh-CN` 查待处理项，程序读取请改用 `status --json`。

## 从 1.x 迁移

1. 保留已有 `.buggps/` 目录及原始代码。将 `.buggps/` 加入项目的 `.gitignore`，分享记录前检查业务文本、路径和补丁。旧记录可以保留为历史依据。
2. 在项目根目录核对 `buggps.config.json` 的 `serve.command` 和本机 URL，只执行可信代码。导入的草稿自身不能授权运行进程。托管验证使用独立端口，页面跳出原服务后不能据此确认修复。Windows 自定义批处理请换成可执行程序或 `["node", "scripts/dev.mjs"]` 这类显式入口。
3. 运行 `npx --no-install buggps doctor --standalone` 检查本机与端口，再用 `npx --no-install buggps inspect --case case.json` 检查草稿。独立检查不会复跑业务场景。
4. 在原始失败代码上复现问题。缺少 `buggps.capture/v2` 采集证据的旧录制要重录。保留完整的文本、输入值与可见性原始状态。仅支持原始顶层页面，嵌套框架和新增标签页中的动作会使录制不完整。
5. 检查器升级到 `buggps.oracle/v12`。以新的 ID 锁定原始失败，用相同预期验证修复，再用 `status --require-verified` 复核当前代码。不要直接改旧锁、填入新检查器版本或覆盖旧记录。
6. `report --id <id> --lang zh-CN --out review.html` 导出离线历史摘要。每次使用新文件名，优先放在工作区外或被 Git 忽略的目录。分享前再次检查。报告不会重新执行应用。

[1.0.0 的安装与历史测试](verification/1.0.0/README.md)保留原版本的证据范围。

## 移除

在安装目录运行 `npm uninstall dsh-bug-gps`。如果是 DSH 插件，请对原 Profile 运行以下命令并重启实例。

```sh
dsh plugin --profile headless remove dsh-bug-gps
dsh --profile headless --dump-config
```

卸载不会清理项目的用例、补丁和运行记录。

## English

Install the exact GitHub archive with the first command above. You can also download the archive and `SHA256SUMS`, verify the archive and run `npm install --ignore-scripts ./dsh-bug-gps-2.1.0.tgz`. Registry publication is independent. Check `npm view dsh-bug-gps@2.1.0 version` before using an npm registry pin.

For the standalone CLI, install Node 20 or later, Git and Chrome or Edge. Run the example with `--lang en` in a new directory. It edits only the seeded app, checks the candidate, reruns the original code and writes `cart/.buggps/reports/coupon.html`. The separate `status --require-verified` command checks whether the saved evidence applies to the current tree. Use a fresh output name outside the tracked source tree when exporting another report.

For DSH, check the [exact host and Node matrix](host-compatibility.md) and make pnpm ≥10 available. Replace the path above with the absolute path to the downloaded archive and use your instance's profile. Restart the same instance, then call `buggps_status` in the target project. Windows headless integration used real hosts and scripted model responses. Desktop installation needs separate confirmation. Status omits application text by default. Only request `include_details: true` for a named `case_id` if it is appropriate to share those values.

**From 2.0** Keep the saved cases and locks. Version 2.1 uses the same evaluator. Review `inconsistent-trace` with a fresh replay if a saved trial contradicts a passing tally.

**From 1.x** Keep old records and the original source. Check the local `serve` command, use a dedicated port and stay on the managed origin. Run only trusted code. Replace custom Windows batch wrappers with executables or Node scripts. Use `doctor --standalone` for prerequisites and `inspect --case case.json` to check input without replay. Re-record drafts that lack `buggps.capture/v2` evidence. Use one top-level page. Under `buggps.oracle/v12`, reproduce the original failure again, use a fresh case ID, then verify the candidate. The [historical evidence](verification/1.0.0/README.md) retains its original scope.

To remove a local install, run `npm uninstall dsh-bug-gps`. For DSH, use the removal commands above with the same profile, then restart. Project evidence stays in place.
