![BugGPS · Record the bug. Verify the fix. · 录下问题，按原预期复核修复。](../media/buggps-hero.webp)

[![GitHub release](https://img.shields.io/github/v/release/lijiaqi-AI-Product-Manager/dsh-bug-gps?color=24bfa5)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/releases/latest) [![npm version](https://img.shields.io/npm/v/dsh-bug-gps?logo=npm&color=24bfa5)](https://www.npmjs.com/package/dsh-bug-gps) [![CI](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/actions/workflows/test.yml/badge.svg?event=pull_request)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/actions/workflows/test.yml) [![CLI Node 20 or newer](https://img.shields.io/badge/CLI_Node-%E2%89%A520-43853d?logo=node.js)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/blob/main/docs/installation.md) [![DSH host matrix](https://img.shields.io/badge/DSH-2_tested_hosts-0d9488)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/blob/main/docs/host-compatibility.md) [![MIT license](https://img.shields.io/github/license/lijiaqi-AI-Product-Manager/dsh-bug-gps?color=3b82f6)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/blob/main/LICENSE)

[安装 / Install](../installation.md) · [演示 / Demo](../media/buggps-demo.gif) · [Sample report](../media/verification.en.html)

# BugGPS · dsh-bug-gps

[简体中文](../../README.md) · [English](README.en.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md)

**Record the bug. Verify the fix against the original expectation.**

Run BugGPS from the command line or in DeepSeek Harness. Record a failure in a browser, define what should happen and check the fix against a separate copy of the original code.

## Try the included example

Start in a new folder with Node.js ≥20, Git and an installed Edge or Chrome. The standalone CLI needs no DSH account.

```sh
npm install --ignore-scripts https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/releases/download/v2.1.0/dsh-bug-gps-2.1.0.tgz
npx --no-install buggps demo cart --run --lang en
npx --no-install buggps status --repo cart --id coupon --require-verified
```

The example reproduces a $17 total that should be $18. It applies a scripted edit in a new Git repository, checks the candidate and replays the original. Open `cart/.buggps/reports/coupon.html` offline. Choose another directory if `cart` already exists.

[Sample report (HTML)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/raw/refs/heads/main/docs/media/verification.en.html) · [PNG](../media/verification.en.png) · [MP4](../media/buggps-demo.mp4) · [JSON](../media/demo-run.json)

![BugGPS](../media/buggps-demo.gif)

The demo uses scripted actions on the included seeded example and preset changes. It shows actual page and tool output with edited keyframes; its duration is not task runtime. The result cards, cursor and captions are presentation overlays.

`inspect` reviews input without launching the app. `report` reads saved runs. `status --require-verified` also checks the current code and exits with an error if the evidence is incomplete.

```sh
npx --no-install buggps doctor --standalone --repo cart
npx --no-install buggps inspect --repo cart --case cart/coupon.json
npx --no-install buggps report --repo cart --id coupon --out report.html --lang en
```

**2.1** · Pick the focused target with Enter or Space. Undo up to ten expectation edits. Filter unresolved cases in the terminal or the exported report. Version 2.0 locks use the same evaluator.

`npx --no-install buggps status --repo cart --attention --lang en`

**1.x → 2.1.0** · `buggps.oracle/v12`

Keep older cases. Reproduce the original failure and use a new ID to lock it with the new evaluator. After upgrading, record older browser drafts again. Locking checks the captured text, values and visibility. Actions in embedded frames or other tabs keep the draft incomplete.

## Load the plugin in DSH

Windows headless checks used two real DSH hosts with a scripted model. [DSH 0.2.1-rc.5 / 0.3.0-rc.4](../host-compatibility.md) · [2.1.0](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/releases/tag/v2.1.0) · [CLI / DSH](../installation.md)

Loading the plugin through `dsh plugin` also requires **pnpm ≥10** on PATH.

```sh
dsh plugin --profile PROFILE add "/absolute/path/dsh-bug-gps-2.1.0.tgz"
dsh --profile PROFILE --dump-config
```

Replace `PROFILE` with the profile your DSH instance uses and the path with the absolute path to the downloaded archive. Restart that instance and call `buggps_status` in the target project to confirm that the tools loaded.

Desktop and command-line instances may use different profiles. Installing into `web` does not establish desktop installation. Check the desktop's bundled DSH version and actual profile before using its plugin manager. The official rc.5 CLI workflow has been exercised; the desktop installation path has not yet completed separate acceptance.

![BugGPS 流程示意 / Workflow illustration: Record → Lock → Fix → Replay → Original-code control.](../media/buggps-workflow.webp)

## How it works

1. **Record:** actions, browser settings and explicit expectations. Optional checkpoints preserve the situation before the symptom; key steps survive shortening.
2. **Lock:** start the app through the saved `serve` command and reproduce the same failure three times by default. Keep the case, baseline and failure evidence.
3. **Repair:** DSH edits application source using your existing configuration.
4. **Verify:** replay the complete recording three times by default, retain the original checks, and reproduce the locked failure in an independent baseline worktree before returning `VERIFIED`.

## Read the result

| Result | Meaning |
|---|---|
| `VERIFIED` | The recorded checks pass and a fresh baseline reproduces the locked failure. |
| `PASSED_UNBOUND` | Checks pass on an external server; the running code cannot be bound to this patch. |
| `NEEDS_REVIEW` | Checks pass with weaker evidence: disabled trigger, absence-only checks, locator drift, evaluator change or failed baseline control. |
| `STILL_FAILING` | The original failure remains. |
| `DIFFERENT_FAILURE` | The scenario still fails, with a different symptom or unmet checkpoint. |
| `TEST_INVALID / ENV_BLOCKED` | Unusable test definition or blocked environment; neither is a reproduced bug. |
| `FLAKY / STALE / CASE_TAMPERED` | Inconsistent runs, code changed during verification, or modified locked evidence. |
| `NO_CODE_CHANGE` | Baseline unchanged. Continue a requested repair; verification-only requests report the unchanged code. |
| `BUDGET_EXHAUSTED / ABORTED` | Budget exhausted or task cancelled; the evidence is incomplete. |

`buggps_status` lists the latest completed valid run. A historical result applies only when the code, case, lock and evaluator still match; `not_current_reasons` explains mismatches. `NO_CODE_CHANGE` retains that verdict and does not confirm a fix.

Tool text previews are limited to 12,000 characters, with verdicts, evidence references and next actions first. When `output_preview: abbreviated` appears, read the referenced draft, case, run record or patch. Complete structured results and checks remain unchanged; do not reconstruct tests or adopt patches from abbreviated text.

## Scope and limits

- A verified result covers the recorded scenario. It does not prove the application has no other bugs.
- Use resettable frontend state. Warm-up replays actions once before counted trials; server-side mutations are outside the accepted scope.
- By default the final checks are sampled for 1,000 ms at a target interval of 50 ms. Sampling gaps and later changes remain outside that observation window.
- Shortening returns a confirmed shorter path within a budget. The complete recording remains authoritative; a global minimum and causal necessity are not promised.
- Snapshots follow Git and exclude ignored dependencies and configuration. Baseline controls record shared root dependencies and copied environment inputs separately. A worktree is not a security sandbox.
- Secret-like inputs store environment references. Heuristic detection can miss sensitive content; inspect artifacts before sharing.
- Locked definitions and provenance are checked for consistency. Shell protection is best effort; hashes are not an unforgeable proof.

[Configuration, full verdicts and detailed limitations](../../README.md)

## Evidence and feedback

The test suite, installable-package check and fixed twelve-case regression set have separate records. Historical cases informed improvements and are an expanded regression set, not a blind holdout. Failures remain in the denominator.

[Case guide](../../bench/RECORDING-GUIDE.md) · [Run records](../../bench/results) · [Browser regressions](../../test/counterexamples.test.js) · [Report a problem](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/issues/new)

Include the DSH version, operating system, expected behavior, exact verdict and a safe reproduction. Remove credentials and private data before sharing.

If BugGPS helped you verify a repair, a Star helps others discover it.

[Host dependency compatibility and package checks](../host-compatibility.md)

[Plugin directories and marketplace integration](../distribution.md) · [Catalog entry preparation](../../distribution/README.md)

MIT · [LICENSE](../../LICENSE)


[Reproduce the external ChartDB repair](../../bench/repairs/chartdb-dbml-index/README.md) · [DSH rc.5](../../bench/results/account-project-chartdb-dbml-index-2026-11-03.json) · [ChartDB fixture: AGPLv3](../../bench/repairs/chartdb-dbml-index/LICENSE)
