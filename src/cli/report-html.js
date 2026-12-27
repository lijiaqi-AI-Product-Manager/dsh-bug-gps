import { nextAction, reportAction } from '../core/advice.js';
import { symbols, symbolNotice } from '../core/symbols.js';
import { style } from './report-style.js';

const escape = value => String(value ?? '—').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ms = n => n === null || n === undefined ? '—' : escape(n) + ' ms';
const time = iso => `<time datetime="${escape(iso)}">${escape(iso?.replace('T', ' ').replace(/\.\d{3}Z$/, ' UTC'))}</time>`;
const icon = '<svg width="30" height="32" viewBox="0 0 30 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6"><path d="M26 13c0 8-11 16-11 16S4 21 4 13a11 11 0 0 1 22 0Z"/><circle cx="15" cy="13" r="4"/><path d="M1 13h8m12 0h8M15 0v7"/></svg>';

export function renderReport(report, language = 'en') {
  const zh = language === 'zh-CN';
  const t = (cn, en) => zh ? cn : en;
  const { contract, original, runs } = report;
  const last = runs[0];
  const title = t('修复验证记录', 'Fix verification history');
  const incomplete = report.skippedFiles || contract.issues.length;
  const supported = last?.supported && !incomplete;
  const summary = incomplete ? t('证据不完整，需要复核', 'Incomplete evidence needs review')
    : supported ? t('本次验证通过', 'The fix passed verification')
    : !last ? t('尚未执行修复验证', 'No verification runs yet')
      : last.verdict === 'VERIFIED' ? t('历史结论需要复核', 'The saved verdict needs review')
        : t('尚未确认修复', 'The fix is unconfirmed');
  const note = incomplete ? t('只能核对可读取的历史记录，无法确认最新结论。', 'Only readable evidence is shown. The latest result cannot be confirmed.')
    : supported
    ? t('候选代码通过了全部检查。独立运行原代码时，原来的问题再次出现。', 'All checks passed on the candidate. An independent replay of the original code reproduced the same failure.')
    : !last ? t('用例已锁定。修改应用后再运行验证。', 'The case is locked. Verify it after changing the application.')
      : t('展开运行记录查看结果与原因。仅凭这份记录无法确认修复。', 'Open the run details to see what happened and what needs review.');
  const binding = contract.binding === 'managed' ? t('独立启动', 'Managed') : t('外部服务', 'External');
  const matched = t('证据相符', 'Evidence matched');
  const review = t('需要复核', 'Review needed');
  const step = t('步骤', 'Step');
  const patchName = p => ({ matched: t('补丁一致', 'Patch matched'), absent: t('无补丁', 'No patch'),
    missing: t('补丁缺失', 'Patch missing'), mismatch: t('补丁不符', 'Patch mismatch'), unreadable: t('补丁不可读', 'Unreadable patch') })[p] ?? '—';
  const tally = phase => {
    const pairs = Object.entries(phase?.tally ?? {});
    if (!pairs.length) return '—';
    return pairs.map(([outcome, n]) => escape(n) + ' ' + (outcome === 'pass' ? t('次通过', 'passed') : outcome === 'fail' ? t('次失败', 'failed') : escape(outcome))).join(' · ');
  };
  const block = (label, phase, expected, matchedFailure) => {
    const state = phase?.status;
    const reproduced = state === 'REPRODUCED';
    const passed = state === 'NOT_REPRODUCED';
    const color = !state ? 'pending' : matchedFailure === false ? 'review'
      : state === expected ? 'verified' : reproduced || passed ? 'fail' : 'review';
    const description = !state ? t('无记录', 'No record')
      : matchedFailure === false ? t('与原问题不符', 'Original failure not matched')
        : matchedFailure === true && reproduced ? t('原问题再次出现', 'Same failure reproduced')
          : reproduced ? t('问题已复现', 'Failure reproduced')
            : passed ? t('未复现问题', 'Not reproduced') : t('需检查此阶段', 'Review this phase');
    const origin = phase?.sameOrigin === false ? t('来源未确认', 'Unconfirmed origin') : '';
    return `<li class="${color}"><h3>${label}</h3><span class="phase">${description}</span><span class="number">${tally(phase)}</span>
      ${state ? `<span class="tag">${escape(state)}</span>` : ''}
      <small>${[ms(phase?.durationMs), origin].filter(Boolean).join(' · ')}</small></li>`;
  };
  const metrics = [
    [t('完整步骤', 'Full steps'), escape(contract.steps)],
    [t('检查点', 'Checkpoints'), escape(contract.checkpoints)],
    [t('观察窗口', 'Observation'), ms(contract.observeMs)],
    [t('运行方式', 'Binding'), binding],
  ];
  const diagnostics = run => {
    const items = [...run.review, ...run.gaps.filter(k => k !== 'not-verified')];
    if (!run.sameContract) items.push('contract-unconfirmed');
    if (run.shortAgrees === false) items.push('short-path-disagrees');
    return items.length ? `<p class="review">${t('复核原因', 'Review')} · <code>${[...new Set(items)].map(escape).join(' · ')}</code></p>` : '';
  };
  const needsReview = runs.filter(run => !run.supported).length;
  const filter = needsReview && needsReview < runs.length ? `<label class="only"><input type="checkbox" id="attention" aria-controls="records">
    ${t('只看需复核的记录', 'Only show runs needing review')} · ${needsReview}</label>` : '';
  const detail = (run, i) => {
    const failed = run.candidate?.trace?.sample?.find(s => s.outcome !== 'pass');
    const location = [failed?.step && step + ' ' + escape(failed.step), failed?.check && t('检查 ', 'Check ') + escape(failed.check)].filter(Boolean);
    return `<details class="${run.supported ? 'supported' : 'unresolved'}"${i === 0 ? ' open' : ''}>
      <summary>${time(run.at)}<span class="tag">${escape(run.verdict)}</span>
      <strong class="${run.supported ? 'verified' : 'review'}">${run.supported ? matched : review}</strong></summary>
      <div class="detail"><p class="tallies"><span>${t('候选代码', 'Candidate')} · ${tally(run.candidate)}</span> <span>${t('原代码对照', 'Control')} · ${tally(run.control)}</span></p>
${location.length ? `<p>${t('首个异常位置', 'First issue in sample')} · ${location.join(' · ')}</p>` : ''}
${diagnostics(run)}
${!run.supported && i ? `<p>${t('下一步', 'Next step')} · ${escape(nextAction(run, language))}</p>` : ''}
      <p class="sub">${patchName(run.patch)} · ${t('代码树', 'Tree')} <code>${escape(run.tree)}</code> · <code>${escape(run.evaluator)}</code></p></div>
    </details>`;
  };
  const trialList = trace => {
    if (!trace.sample?.length) return '';
    const outcome = value => {
      switch (value) {
        case 'pass': return t('通过', 'Passed');
        case 'fail': return t('失败', 'Failed');
        case 'step-error': return t('操作异常', 'Action error');
        case 'env-error': return t('环境异常', 'Environment error');
        case 'precondition-fail': return t('前置条件不符', 'Precondition failed');
        case 'budget-exhausted': return t('超出预算', 'Budget exceeded');
        case 'aborted': return t('中断', 'Aborted');
        case 'test-invalid': return t('用例无效', 'Invalid case');
        default: return t('未知', 'Unknown');
      }
    };
    const sample = trace.sample.slice(0, 12);
    return `<div class="trials"><h3>${t('回放样本', 'Trial sample')}</h3><ol>${sample.map(row => {
      const at = [row.step && step + ' ' + escape(row.step),
        row.check && t('检查 ', 'Check ') + escape(row.check)].filter(Boolean);
      return `<li><code>#${escape(row.run)}</code>
        <strong class="${row.outcome === 'pass' ? 'verified' : 'fail'}">${outcome(row.outcome)}${row.late ? t(' · 延迟', ' · Late') : ''}</strong>
        <span>${at.join(' · ')}</span><code>${ms(row.ms)}</code></li>`;
    }).join('')}</ol>
    ${trace.omitted ? `<small>${t('未列出其余轮次', 'Other trials omitted')} · ${escape(trace.omitted)}</small>` : ''}
    </div>`;
  };
  const trace = last?.candidate?.trace;
  const rows = trace?.slowest?.filter(row => row.step && row.meanMs !== null) ?? [];
  const max = Math.max(1, ...rows.map(row => row.meanMs));
  const sampleLabel = row => Number.isSafeInteger(row.samples)
    ? (zh ? row.samples + ' 次计时' : row.samples + (row.samples === 1 ? ' timing' : ' timings')) : '';
  const bars = rows.map(row => {
    const width = Math.max(0, Math.min(100, Math.round(row.meanMs * 100 / max))) || 0;
    return `<li><span>${step} ${escape(row.step)}</span><span class="rail" aria-hidden="true"><b style="width:${width}%"></b></span><code>${ms(row.meanMs)}</code>
      <small>${[row.maxMs != null && t('峰值 ', 'Peak ') + ms(row.maxMs), sampleLabel(row)].filter(Boolean).join(' · ')}</small></li>`;
  }).join('');
  const link = t('查看运行记录', 'Run history');
  const checks = contract.checks.map(escape).join(' · ') + (contract.moreChecks ? ' +' + escape(contract.moreChecks) : '');
  return `<!doctype html>
<html lang="${zh ? 'zh-CN' : 'en'}"><head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>BugGPS · ${title}</title><style>${style}</style></head>
<body>${symbolNotice}<div class="wrap" id="top">
<header><span class="brand">${icon}BugGPS</span><a class="jump" href="#history">${link} ${symbols.next}</a></header>
<main><div class="hero"><div class="result">
<div class="eyebrow">${title}　/　${t('离线快照', 'Offline snapshot')}</div>
<h1 class="${supported ? 'verified' : 'review'}">${summary}</h1>
<p>${note}</p>
<small class="scope">${t('本报告未检查当前工作区。', 'This report did not check the current working tree.')}</small>
${last ? time(last.at) : ''}
</div>
<aside class="guide">
<h2>${supported ? symbols.check : symbols.review}${t('下一步', 'Next step')}</h2>
<p>${escape(reportAction(report, language))}</p>
${last ? `<small>${patchName(last.patch)} · <code>${escape(last.tree)}</code></small>` : ''}
</aside>
${incomplete ? `<div class="note warn">${t('部分证据不可用，以下仅展示可读取的记录。项目中跳过的文件数', 'Some evidence is unavailable. Showing readable runs only. Skipped project files')} · ${escape(report.skippedFiles)} ${contract.issues.map(escape).join(' · ')}</div>` : ''}
</div>
<dl class="metrics">${metrics.map(([key, value]) => `<div><dt>${key}</dt><dd>${value}</dd></div>`).join('')}</dl>
<section><h2>${incomplete ? t('最近可读记录', 'Latest readable record') : t('最近一次验证', 'Latest verification')}</h2>
<p class="sub">${t('检查类型', 'Checks')} · <code>${checks}</code></p>
<ol class="track">
${block(t('锁定时的失败', 'Original failure'), last && !last.sameContract ? null : original, 'REPRODUCED')}
${block(t('修复后的代码', 'Candidate'), last?.candidate, 'NOT_REPRODUCED')}
${block(t('独立原代码对照', 'Original code control'), last?.control, 'REPRODUCED', last?.matchesOriginal)}</ol>
${last ? diagnostics(last) : ''}
</section>
${trace ? `<section><h2>${t('候选代码回放', 'Candidate replay')}</h2>
<div class="details"><div><h3>${t('操作平均耗时', 'Mean action time')}</h3>${bars ? `<ol class="bars">${bars}</ol>` : `<p>${t('暂无已完成的操作计时。', 'No action timings were recorded.')}</p>`}
<small>${t('只统计完成计时的操作，最多显示五步。', 'Up to five steps with recorded action times.')}</small></div>
<div><h3>${t('观察与异常', 'Sampling and failures')}</h3>
<p>${t('每轮最少采样', 'Minimum samples per run')} · <code>${escape(last.candidate.minimumSamples)}</code></p>
<p>${t('最大采样间隔', 'Largest sample gap')} · <code>${ms(trace.peakGapMs)}</code></p>
<p>${t('延迟失败', 'Late failures')} · <code>${escape(trace.lateFailures)}</code>　${t('页面错误', 'Page errors')} · <code>${escape(trace.pageErrors)}</code></p></div></div>${trialList(trace)}</section>` : ''}
<section id="history"><div class="row"><h2>${t('运行记录', 'Run history')}</h2><small>${t('按完成时间倒序', 'Newest completion first')} · ${runs.length} / ${escape(report.total)}</small></div>
${filter}
<div id="records">${runs.map(detail).join('') || `<p>${t('尚无记录', 'No runs yet')}</p>`}</div>
${report.omitted ? `<p class="sub omission">${t('还有更早的记录未导出。数量', 'Earlier runs outside this export')} · ${escape(report.omitted)}</p>` : ''}
<div class="note commands">${t('在受信任的原项目中运行', 'In the trusted project, run')} <code>buggps status <span>--require-verified</span></code> ${t('核对当前代码。需要重新回放时，使用', 'to check current evidence. For a new replay use')} <code>buggps verify <span>--id &lt;id&gt;</span></code></div>
</section></main>
<footer><span>BugGPS　/　${escape(report.evaluator)}</span><span>${t('报告只反映已保存的场景与观察窗口。', 'Limited to the saved scenario and observation window.')}</span></footer></div></body></html>
`;
}
