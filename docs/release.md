## BugGPS 2.1.0

**从一次真实失败到一份可复核的修复记录。** 独立 CLI 需要 Git、Node 20 或更新版本，以及本机 Edge 或 Chrome。DSH 插件已在 Windows 的 0.2.1-rc.5 和 0.3.0-rc.4 两个版本上做过隔离的 headless 测试。测试使用真实宿主、脚本模型和内置示例。

2.1 增加键盘选取和预期撤销。`status --attention --lang zh-CN` 直接列出待处理用例。离线报告新增逐次回放样本、复核筛选、深色模式和打印布局。2.0 的锁使用相同的评估器。历史记录缺失或样本与结论不符时，请先核对证据。

下载下方的 `dsh-bug-gps-2.1.0.tgz`。在一个新的工作目录中运行以下命令。

```sh
npm install ./dsh-bug-gps-2.1.0.tgz --ignore-scripts
npx --no-install buggps demo cart --run --lang zh-CN
npx --no-install buggps status --repo cart --id coupon --require-verified
```

示例在新建的 `cart` 目录复现购物车总价错误，应用一处预设修复，再独立复跑原代码并生成 `cart/.buggps/reports/coupon.html`。示例不会调用模型。请保留已有目录，改用新目录名重试。

- `inspect` 检查输入、步骤和服务配置，不启动浏览器。
- `report` 导出可离线打开的中英文历史报告。`status --require-verified` 另行检查当前代码与证据是否一致。
- 托管验证会留意跳转离开原服务、补丁缺失、锁定文件改动与观察不完整。补丁保留二进制及非 UTF-8 字节。
- 旧用例原件可以保留。评估器升级到 `buggps.oracle/v12` 后，旧版失败证据须先在原始代码上重新确认，再使用新 ID 锁定。已有文件不会被自动覆盖。
- DSH 的状态列表默认省略业务文本。Windows 自定义批处理请改为可执行文件或 Node 加脚本路径。只运行可信项目的启动命令。

[升级与使用说明](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/blob/v2.1.0/docs/installation.md) · [宿主测试范围](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/blob/v2.1.0/docs/host-compatibility.md)

## 发布渠道

GitHub 发行附件和 npm 注册表分别核验。仓库仅在维护者设置 `BUGGPS_NPM_PUBLISH=true` 并配置好发布身份后自动推送到 npm。否则使用下载并核验过的同一份 `.tgz` 单独发布。

## English

Version 2.1 adds keyboard picking, expectation undo and `status --attention`. Offline reports include trial samples, review filters and a dark palette. Existing 2.0 locks use the same evaluator. A conflicting trial summary prevents the saved record from satisfying the current verification gate.

Install the attached archive with the command above. Use `--lang en` for the English walkthrough. The seeded demo applies a scripted edit in a fresh directory, checks the corrected total against a separately restored original and generates an offline HTML report.

Keep existing evidence. Reconfirm older failures on the original code under a new case ID when the evaluator changes. Check `status --require-verified` against the intended working tree before citing a previous success. A saved report only describes historical runs. Windows custom batch files need an executable or an explicit Node entry point.

The attached `SHA256SUMS` covers the npm archive and runtime software bill of materials. Publication on the npm registry is a separate step. See the [installation guide](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/blob/v2.1.0/docs/installation.md) for exact host versions and migration details.
