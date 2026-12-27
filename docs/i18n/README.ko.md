![BugGPS · Record the bug. Verify the fix. · 录下问题，按原预期复核修复。](../media/buggps-hero.webp)

[![GitHub release](https://img.shields.io/github/v/release/lijiaqi-AI-Product-Manager/dsh-bug-gps?color=24bfa5)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/releases/latest) [![npm version](https://img.shields.io/npm/v/dsh-bug-gps?logo=npm&color=24bfa5)](https://www.npmjs.com/package/dsh-bug-gps) [![CI](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/actions/workflows/test.yml/badge.svg?event=pull_request)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/actions/workflows/test.yml) [![CLI Node 20 or newer](https://img.shields.io/badge/CLI_Node-%E2%89%A520-43853d?logo=node.js)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/blob/main/docs/installation.md) [![DSH host matrix](https://img.shields.io/badge/DSH-2_tested_hosts-0d9488)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/blob/main/docs/host-compatibility.md) [![MIT license](https://img.shields.io/github/license/lijiaqi-AI-Product-Manager/dsh-bug-gps?color=3b82f6)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/blob/main/LICENSE)

[安装 / Install](../installation.md) · [演示 / Demo](../media/buggps-demo.gif) · [보고서 예시](../media/verification.en.html)

# BugGPS · dsh-bug-gps

[简体中文](../../README.md) · [English](README.en.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Português (Brasil)](README.pt-BR.md)

**문제를 기록하고, 처음 정한 기대대로 고쳐졌는지 확인하세요.**

BugGPS는 명령줄과 DeepSeek Harness에서 사용할 수 있습니다. 브라우저 동작과 기대 결과를 기록하고 수정한 코드와 원래 코드를 각각 실행해 확인합니다.

## 내장 예제 실행

Node.js 20 이상, Git, Edge 또는 Chrome을 설치하고 빈 폴더에서 시작하세요. CLI만 사용할 때는 DSH가 필요 없습니다.

```sh
npm install --ignore-scripts https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/releases/download/v2.1.0/dsh-bug-gps-2.1.0.tgz
npx --no-install buggps demo cart --run --lang en
npx --no-install buggps status --repo cart --id coupon --require-verified
```

이 예제는 합계가 18달러여야 하는데 17달러로 표시되는 문제를 재현합니다. 새 Git 저장소에 미리 준비한 수정을 적용하고 원본을 다시 실행합니다. `cart/.buggps/reports/coupon.html`을 오프라인으로 열 수 있습니다. `cart`가 이미 있으면 다른 이름을 사용하세요.

[보고서 예시 (HTML)](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/raw/refs/heads/main/docs/media/verification.en.html) · [PNG](../media/verification.en.png) · [MP4](../media/buggps-demo.mp4) · [JSON](../media/demo-run.json)

![BugGPS](../media/buggps-demo.gif)

데모는 의도적으로 결함을 넣은 예제를 스크립트로 조작하고 준비된 변경을 적용합니다. 화면과 도구 출력은 실제 실행 결과지만 주요 프레임을 편집했으므로 영상 길이는 작업 시간이 아닙니다. 결과 카드, 커서와 자막은 연출용 표시입니다.

`inspect`는 앱을 실행하지 않고 입력을 검사합니다. `report`는 실행 기록을 보여 줍니다. `status --require-verified`는 현재 코드도 확인하고 근거가 부족하면 오류를 반환합니다.

```sh
npx --no-install buggps doctor --standalone --repo cart
npx --no-install buggps inspect --repo cart --case cart/coupon.json
npx --no-install buggps report --repo cart --id coupon --out report.html --lang en
```

**2.1** · Enter 또는 스페이스로 대상을 선택하고 최근 기댓값 편집을 10회까지 취소할 수 있습니다. 터미널과 보고서에서 검토할 항목을 필터링합니다. 2.0과 같은 평가기를 사용합니다.

`npx --no-install buggps status --repo cart --attention --lang en`

**1.x → 2.1.0** · `buggps.oracle/v12`

이전 기록은 보존하고 원래 코드에서 실패를 재현한 후 새 ID로 검증 조건을 고정하세요. 업그레이드 후에는 이전 브라우저 기록을 다시 만드세요. 잠글 때 기록한 텍스트, 입력값과 표시 상태를 확인합니다. 프레임이나 다른 탭의 작업이 있으면 미완료 기록으로 처리합니다.

## DSH에서 플러그인 로드

Windows에서 실제 DSH 호스트를 헤드리스로 실행하고 스크립트로 모델 응답을 제공해 확인했습니다. [DSH 0.2.1-rc.5 / 0.3.0-rc.4](../host-compatibility.md) · [2.1.0](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/releases/tag/v2.1.0) · [CLI / DSH](../installation.md)

`dsh plugin`으로 로드하려면 PATH에 **pnpm ≥10**도 필요합니다.

```sh
dsh plugin --profile PROFILE add "/absolute/path/dsh-bug-gps-2.1.0.tgz"
dsh --profile PROFILE --dump-config
```

`PROFILE`을 실제 사용하는 프로필로, 경로를 다운로드한 파일의 절대 경로로 바꾸세요. 해당 DSH 인스턴스를 다시 시작하고 대상 프로젝트에서 `buggps_status`를 호출하세요. 설정 항목이 존재하는 것만으로 도구가 로드되었다고 볼 수 없습니다.

데스크톱과 CLI는 서로 다른 프로필을 사용할 수 있습니다. `web`에 설치한 결과는 데스크톱 설치를 확인해 주지 않습니다. 데스크톱에 포함된 DSH 버전과 실제 프로필을 확인한 후 앱의 플러그인 관리 기능을 사용하세요. 공식 rc.5 CLI 흐름은 검증했지만 데스크톱 설치 경로의 별도 검증은 아직 완료되지 않았습니다.

![BugGPS 流程示意 / Workflow illustration: Record → Lock → Fix → Replay → Original-code control.](../media/buggps-workflow.webp)

## 작동 흐름

1. **기록:** 동작, 브라우저 설정과 명시적인 기대 결과를 저장합니다. 체크포인트는 중간 상태를, 핵심 단계는 축약 시 남길 동작을 고정합니다.
2. **고정:** 저장한 `serve` 명령으로 앱을 시작하고 동일한 실패가 3회(기본값) 재현되는지 확인합니다.
3. **수정:** DSH가 기존 설정을 사용해 앱 소스를 수정합니다.
4. **검증:** 원래 조건으로 전체 기록을 3회(기본값) 재생합니다. 독립된 기준 코드에서도 원래 실패가 재현되어야 `VERIFIED`가 됩니다.

## 결과 읽기

| 판정 | 의미 |
|---|---|
| `VERIFIED` | 기록된 검사를 통과하고 새 기준 코드 대조에서도 원래 실패가 재현되었습니다. |
| `PASSED_UNBOUND` | 외부 서버의 검사는 통과했지만 실행 코드와 패치를 연결할 수 없습니다. |
| `NEEDS_REVIEW` | 비활성화된 동작, 부재만 확인하는 조건, 위치 지정 후보나 검사기 변경, 기준 코드 대조 실패 등으로 검토가 필요합니다. |
| `STILL_FAILING / DIFFERENT_FAILURE` | 원래 실패가 남아 있거나 다른 증상·체크포인트에서 실패했습니다. |
| `TEST_INVALID / ENV_BLOCKED` | 실행할 수 없는 검사 정의 또는 막힌 환경입니다. 문제 재현 성공이 아닙니다. |
| `FLAKY / STALE / CASE_TAMPERED` | 실행 결과 불일치, 검증 중 코드 변경 또는 고정된 증거 변경을 발견했습니다. |
| `NO_CODE_CHANGE` | 고정 이후 코드가 바뀌지 않았습니다. 수정 요청이면 수정과 재검증을 계속하고, 검증만 요청한 경우 변경 없음을 보고합니다. |
| `BUDGET_EXHAUSTED / ABORTED` | 예산 소진 또는 작업 취소로 증거가 완성되지 않았습니다. |

`buggps_status`는 완료 시각을 기준으로 가장 최근의 유효한 실행을 표시합니다. 과거 결과는 코드, 사례, 고정 정보와 검사기가 일치할 때만 현재에도 적용됩니다. 불일치 이유는 `not_current_reasons`에 표시됩니다. `NO_CODE_CHANGE`는 코드가 바뀌지 않았다는 판정이며 수정 성공을 뜻하지 않습니다.

도구 텍스트 미리보기는 최대 12,000자이며 판정, 증거 참조와 다음 작업을 먼저 표시합니다. `output_preview: abbreviated`가 나타나면 참조된 초안, 사례, 실행 기록이나 패치를 읽으세요. 전체 구조화 결과와 검사 조건은 바뀌지 않습니다. 생략된 텍스트로 테스트를 재구성하거나 패치를 적용하지 마세요.

## 범위와 제한

- 검증 결과는 기록한 시나리오에만 적용됩니다. 다른 버그가 없음을 증명하지 않습니다.
- 매번 초기화할 수 있는 프런트엔드 상태가 대상입니다. 측정 전에 한 차례 예비 재생하므로 서버 데이터를 변경하는 동작은 검증 범위 밖입니다.
- 최종 조건은 기본 1,000 ms 동안 목표 간격 50 ms로 검사합니다. 표본 사이와 관찰 창 이후의 변화는 포함하지 않습니다.
- 축약은 예산 안에서 확인한 더 짧은 경로입니다. 최종 판정은 전체 기록을 기준으로 하며 전역 최단 경로나 인과관계를 보장하지 않습니다.
- 스냅샷은 Git을 따르며 무시된 의존성과 설정을 포함하지 않습니다. 기준 코드의 공유 의존성과 환경 입력은 별도로 기록합니다. worktree는 보안 샌드박스가 아닙니다.
- 민감해 보이는 입력은 환경 변수 참조로 저장하지만 탐지가 완전하지 않습니다. 공유 전에 산출물을 확인하세요.
- 정의와 기록의 일관성을 확인합니다. shell 보호는 가능한 범위의 조치이며 해시만으로 위조를 방지할 수는 없습니다.

[설정·전체 판정·상세 제한](../../README.md)

## 증거와 피드백

테스트, 설치 패키지 검사와 고정된 12개 회귀 사례는 별도로 기록됩니다. 과거 사례는 구현 개선에 사용된 확장 회귀 세트이며 미공개 평가 세트가 아닙니다. 실패도 분모에 남깁니다.

[사례 가이드](../../bench/RECORDING-GUIDE.md) · [실행 기록](../../bench/results) · [브라우저 회귀 테스트](../../test/counterexamples.test.js) · [문제 신고](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/issues/new)

DSH 버전, 운영체제, 기대 동작, 정확한 판정과 안전하게 공유할 재현 절차를 포함하세요. 자격 증명과 비공개 데이터는 제거하세요.

수정을 확인하는 데 도움이 되었다면 Star로 알려 주세요.

[호스트 의존성과 패키지 호환성 검사](../host-compatibility.md)

MIT · [LICENSE](../../LICENSE)


[외부 ChartDB 수정 사례 재검증](../../bench/repairs/chartdb-dbml-index/README.md) · [DSH rc.5](../../bench/results/account-project-chartdb-dbml-index-2026-11-03.json) · [ChartDB 검증 자료: AGPLv3](../../bench/repairs/chartdb-dbml-index/LICENSE)
