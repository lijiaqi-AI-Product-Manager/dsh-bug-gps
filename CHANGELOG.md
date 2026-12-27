# Changelog

## 2.1.0

- Review the evidence and next step before accepting a historical verdict. Inconsistent saved traces no longer satisfy the verification gate. Unreadable records qualify the headline. Existing 2.0 locks retain `buggps.oracle/v12`.
- Filter open work with `status --attention` or the DSH `attention_only` option. The gate retains its full selected scope. Status and report text now support `--lang zh-CN` and `--lang en`.
- Compare phases, per-trial outcomes, slow-step sample counts, peaks and late failures offline. Use the review filter, dark mode or print layout without loading scripts.
- Pick a focused element with Enter or Space. Preview a target before selecting it, undo up to ten expectation edits and keep focused controls visible where space permits. Protect nested sensitive fields before resolving parent groups.

## 2.0.0

### Run and review

- Run the seeded shopping cart from start to finish with `buggps demo cart --run`, then open the offline report in English or Chinese. The scripted edit is confined to a new example repository.
- Inspect a case before launching the application. Check standalone requirements separately from DSH with `doctor --standalone`.
- Export historical runs with `report`. Require current evidence with `status --require-verified`. Trace summaries show slow steps, sampling gaps and page errors.
- Move the browser toolbar away from an active target on narrow screens and review incomplete captures before saving.

### Evidence and compatibility

- Write case files and patches without replacing earlier evidence. Preserve binary and non-UTF-8 patch bytes. Verify bindings, independent baseline controls and case identity before exposing a patch.
- Keep imported case commands inert, keep replay secrets out of local application child processes and reject managed passes that depend on another origin.
- Exercise packed installs on Windows with Node 20 and 24. Check two DSH headless hosts with scripted responses, 0.2.1-rc.5 and 0.3.0-rc.4.

### Migration

- Keep old locks and runs. With `buggps.oracle/v12`, reproduce the original failure and lock it under a new case ID. Re-record drafts that lack current capture evidence.
- The DSH status summary omits original values by default. Request `include_details: true` only for one explicit `case_id` when sharing is appropriate.
- Replace custom Windows batch launchers with an executable or a Node entry point. Configure a trusted managed command in the project. See [installation and migration](docs/installation.md).

## 1.0.0

[Archived installation evidence](docs/verification/1.0.0/npm.json) and the [historical checklist](https://github.com/lijiaqi-AI-Product-Manager/dsh-bug-gps/issues/4) document the first stable release for DSH 0.2.1-rc.5.

- Browser action capture, explicit expected results, repeatable reproduction and budgeted path reduction.
- Frozen checks and code baselines, candidate verification and a fresh original-code control; distinct outcomes for blocked environments, invalid checks, instability and inconclusive results.
- Frozen regression cases, patches and local run artifacts with bounded summaries.
- DSH tools and an on-demand workflow skill; independent CLI, a runnable seeded example and Chinese-first multilingual documentation.
- Directory metadata, ordered screenshots, a storefront icon and prepared catalog entries; listing and recommendation applications remain pending.
- CLI `--version` / `-v` and JSON version identity; environment diagnostics enforce the tested host version and bound tool output and execution time.
- Completed-run ordering and explicit historical applicability checks for code, frozen conditions and evaluator versions.
- Tool previews limited to 12,000 characters with evidence references and next actions first; complete structured values and saved evidence remain unchanged.
- Inconclusive original-code controls retain the failed step and bounded trial issues in saved records and tool previews; mixed results still require review.
- Action replay gives earlier recorded targets a bounded chance to appear before using a fallback. Immediate observations retain their sampling behavior; v9 marks earlier evaluator records for renewed verification.

These results refer to the first release. Desktop acceptance is tracked separately.
