import { symbols, symbolNotice } from './symbols.js';
import { hasPositiveCheck } from './oracle.js';

const messages = {
  'zh-CN': {
    recording: '录制中', picking: '请选择页面元素 · Esc 取消', stopped: '录制已结束', steps: '已记录 {n} 步',
    expectations: '已设置 {n} 项预期', expectationOne: '已设置 1 项预期', checkpoints: '{n} 个检查点', pins: '{n} 个关键步骤', noExpectation: '尚未设置预期',
    text: '预期文本', value: '预期输入值', visible: '应可见', hidden: '应消失', noError: '不应报错', checkpoint: '此刻应为', pin: '上一步是关键',
    finish: '结束录制', more: '更多检查', language: '界面语言', collapse: '收起工具栏', expand: '展开工具栏', move: '移动到其他角落', cancel: '取消选取',
    help: '操作页面重现问题，再标出正确结果。', pickHelp: '点击要检查的页面元素；这次点击不会执行页面操作。', checkpointHelp: '检查点固定此刻状态，修复前后都必须保持。',
    missing: '尚未设置正向预期，当前记录不能确认修复。', issues: '{n} 项录制问题，当前记录不可用于验证。', continue: '继续录制', incomplete: '保留未完成记录并结束',
    'expectation-set': '预期已记录', 'checkpoint-set': '检查点已记录', 'key-set': '关键步骤已标记', 'selection-cancelled': '已取消选取',
    'no-error-set': '已添加不应报错；还需标出应出现的正确结果。', 'secret-refused': '敏感字段不能作为预期。', 'unsupported-input': '部分操作未能完整记录，请查看录制问题并重新录制。', disconnected: '记录连接中断，请检查宿主任务状态。',
    expectedPrompt: '当前内容：{value}\n正确应该是什么？', checkpointPrompt: '此刻应该是什么？', summary: '当前验收条件', remaining: '另有 {n} 项预期',
  },
  en: {
    recording: 'Recording', picking: 'Choose a page element · Esc to cancel', stopped: 'Recording finished', steps: '{n} steps recorded',
    expectations: '{n} expectations set', expectationOne: '1 expectation set', checkpoints: '{n} checkpoints', pins: '{n} pinned steps', noExpectation: 'No expectation set',
    text: 'Expected text', value: 'Expected input value', visible: 'Should be visible', hidden: 'Should disappear', noError: 'No page error', checkpoint: 'Checkpoint', pin: 'Keep previous step',
    finish: 'Finish recording', more: 'More checks', language: 'Interface language', collapse: 'Collapse toolbar', expand: 'Expand toolbar', move: 'Move to another corner', cancel: 'Cancel selection',
    help: 'Reproduce the problem, then mark the correct result.', pickHelp: 'Choose the element to check. This click will not operate the page.', checkpointHelp: 'A checkpoint preserves this state before and after a fix.',
    missing: 'No positive expectation is set. This recording cannot confirm a fix.', issues: '{n} recording issues; this recording cannot be used for verification.', continue: 'Continue recording', incomplete: 'Keep incomplete recording and finish',
    'expectation-set': 'Expectation recorded', 'checkpoint-set': 'Checkpoint recorded', 'key-set': 'Previous step pinned', 'selection-cancelled': 'Selection cancelled',
    'no-error-set': 'No-error check added. Also mark a correct result that should appear.', 'secret-refused': 'A sensitive field cannot be an expectation.', 'unsupported-input': 'Some actions were not fully captured. Review the recording issues and record again.', disconnected: 'Recording connection lost. Check the host task.',
    expectedPrompt: 'Current content: {value}\nWhat should it be?', checkpointPrompt: 'What should be shown at this point?', summary: 'Current acceptance checks', remaining: '{n} more expectations',
  },
  ja: {
    recording: '記録中', picking: 'ページの要素を選択 · Esc で取消', stopped: '記録が終了しました', steps: '{n} ステップを記録',
    expectations: '期待する結果を {n} 件設定', expectationOne: '期待する結果を 1 件設定', checkpoints: 'チェックポイント {n} 件', pins: '固定ステップ {n} 件', noExpectation: '期待する結果が未設定です',
    text: '期待するテキスト', value: '期待する入力値', visible: '表示されること', hidden: '消えること', noError: 'ページエラーなし', checkpoint: 'チェックポイント', pin: '直前の操作を保持',
    finish: '記録を終了', more: 'その他のチェック', language: '表示言語', collapse: 'ツールバーを折りたたむ', expand: 'ツールバーを開く', move: '別の隅へ移動', cancel: '選択を取り消す',
    help: '問題を再現し、正しい結果を指定してください。', pickHelp: '確認する要素を選択します。このクリックはページを操作しません。', checkpointHelp: '修正の前後でこの時点の状態を維持します。',
    missing: '正しい結果が未設定のため、修正を確認できません。', issues: '記録の問題 {n} 件。この記録は検証に使用できません。', continue: '記録を続ける', incomplete: '未完了の記録を残して終了',
    'expectation-set': '期待する結果を記録しました', 'checkpoint-set': 'チェックポイントを記録しました', 'key-set': '直前の操作を固定しました', 'selection-cancelled': '選択を取り消しました',
    'no-error-set': 'エラーなしを追加しました。表示されるべき正しい結果も指定してください。', 'secret-refused': '機密項目は期待する結果に指定できません。', 'unsupported-input': '一部の操作を完全に記録できませんでした。記録の問題を確認し、記録し直してください。', disconnected: '記録の接続が切れました。ホストのタスクを確認してください。',
    expectedPrompt: '現在の内容：{value}\n正しい内容は何ですか？', checkpointPrompt: 'この時点で表示されるべき内容は？', summary: '現在の確認条件', remaining: 'その他 {n} 件の期待する結果',
  },
  ko: {
    recording: '기록 중', picking: '페이지 요소 선택 · Esc로 취소', stopped: '기록 완료', steps: '{n}단계 기록됨',
    expectations: '기대 결과 {n}개 설정됨', expectationOne: '기대 결과 1개 설정됨', checkpoints: '체크포인트 {n}개', pins: '고정 단계 {n}개', noExpectation: '기대 결과가 없습니다',
    text: '기대 텍스트', value: '기대 입력값', visible: '표시되어야 함', hidden: '사라져야 함', noError: '페이지 오류 없음', checkpoint: '체크포인트', pin: '이전 단계 유지',
    finish: '기록 종료', more: '추가 검사', language: '인터페이스 언어', collapse: '도구 모음 접기', expand: '도구 모음 펼치기', move: '다른 모서리로 이동', cancel: '선택 취소',
    help: '문제를 재현한 뒤 올바른 결과를 지정하세요.', pickHelp: '검사할 요소를 선택하세요. 이 클릭은 페이지를 조작하지 않습니다.', checkpointHelp: '수정 전후에 이 시점의 상태를 유지합니다.',
    missing: '올바른 결과를 지정하지 않아 수정 여부를 확인할 수 없습니다.', issues: '기록 문제 {n}개. 이 기록은 검증에 사용할 수 없습니다.', continue: '계속 기록', incomplete: '미완료 기록을 남기고 종료',
    'expectation-set': '기대 결과 기록됨', 'checkpoint-set': '체크포인트 기록됨', 'key-set': '이전 단계 고정됨', 'selection-cancelled': '선택 취소됨',
    'no-error-set': '오류 없음 검사를 추가했습니다. 표시되어야 할 올바른 결과도 지정하세요.', 'secret-refused': '민감한 필드는 기대 결과로 지정할 수 없습니다.', 'unsupported-input': '일부 작업이 완전히 기록되지 않았습니다. 기록 문제를 확인하고 다시 기록하세요.', disconnected: '기록 연결이 끊겼습니다. 호스트 작업을 확인하세요.',
    expectedPrompt: '현재 내용: {value}\n올바른 내용은 무엇인가요?', checkpointPrompt: '이 시점에 무엇이 표시되어야 하나요?', summary: '현재 확인 조건', remaining: '기대 결과 {n}개 더 있음',
  },
  de: {
    recording: 'Aufzeichnung läuft', picking: 'Seitenelement wählen · Esc bricht ab', stopped: 'Aufzeichnung beendet', steps: '{n} Schritte aufgezeichnet',
    expectations: '{n} Erwartungen festgelegt', expectationOne: '1 Erwartung festgelegt', checkpoints: '{n} Prüfpunkte', pins: '{n} feste Schritte', noExpectation: 'Keine Erwartung festgelegt',
    text: 'Erwarteter Text', value: 'Erwarteter Eingabewert', visible: 'Soll sichtbar sein', hidden: 'Soll verschwinden', noError: 'Kein Seitenfehler', checkpoint: 'Prüfpunkt', pin: 'Letzten Schritt behalten',
    finish: 'Aufzeichnung beenden', more: 'Weitere Prüfungen', language: 'Oberflächensprache', collapse: 'Werkzeugleiste einklappen', expand: 'Werkzeugleiste ausklappen', move: 'In eine andere Ecke verschieben', cancel: 'Auswahl abbrechen',
    help: 'Problem reproduzieren, dann das richtige Ergebnis markieren.', pickHelp: 'Zu prüfendes Element wählen. Dieser Klick bedient die Seite nicht.', checkpointHelp: 'Ein Prüfpunkt erhält diesen Zustand vor und nach der Korrektur.',
    missing: 'Ein positives Ergebnis fehlt. Diese Aufzeichnung kann keine Korrektur bestätigen.', issues: '{n} Aufzeichnungsprobleme; diese Aufzeichnung ist nicht zur Prüfung geeignet.', continue: 'Weiter aufzeichnen', incomplete: 'Unvollständige Aufzeichnung behalten und beenden',
    'expectation-set': 'Erwartung aufgezeichnet', 'checkpoint-set': 'Prüfpunkt aufgezeichnet', 'key-set': 'Letzter Schritt fixiert', 'selection-cancelled': 'Auswahl abgebrochen',
    'no-error-set': 'Fehlerfreiheit hinzugefügt. Auch ein richtiges Ergebnis markieren.', 'secret-refused': 'Ein sensibles Feld kann keine Erwartung sein.', 'unsupported-input': 'Einige Aktionen wurden nicht vollständig erfasst. Aufzeichnungsprobleme prüfen und erneut aufzeichnen.', disconnected: 'Verbindung zur Aufzeichnung verloren. Host-Aufgabe prüfen.',
    expectedPrompt: 'Aktueller Inhalt: {value}\nWie sollte er lauten?', checkpointPrompt: 'Was sollte an dieser Stelle angezeigt werden?', summary: 'Aktuelle Abnahmeprüfungen', remaining: '{n} weitere Erwartungen',
  },
  fr: {
    recording: 'Enregistrement en cours', picking: 'Choisir un élément · Échap pour annuler', stopped: 'Enregistrement terminé', steps: '{n} étapes enregistrées',
    expectations: '{n} résultats attendus définis', expectationOne: '1 résultat attendu défini', checkpoints: '{n} points de contrôle', pins: '{n} étapes conservées', noExpectation: 'Aucun résultat attendu défini',
    text: 'Texte attendu', value: 'Valeur de saisie attendue', visible: 'Doit être visible', hidden: 'Doit disparaître', noError: 'Aucune erreur de page', checkpoint: 'Point de contrôle', pin: 'Conserver la dernière étape',
    finish: 'Terminer l’enregistrement', more: 'Autres contrôles', language: 'Langue de l’interface', collapse: 'Réduire la barre d’outils', expand: 'Développer la barre d’outils', move: 'Déplacer vers un autre coin', cancel: 'Annuler la sélection',
    help: 'Reproduisez le problème, puis indiquez le résultat correct.', pickHelp: 'Choisissez l’élément à vérifier. Ce clic n’active pas la page.', checkpointHelp: 'Ce point conserve l’état actuel avant et après la correction.',
    missing: 'Aucun résultat positif n’est défini. Cet enregistrement ne peut pas confirmer une correction.', issues: '{n} problèmes d’enregistrement ; cet enregistrement ne peut pas servir à la vérification.', continue: 'Continuer l’enregistrement', incomplete: 'Conserver l’enregistrement incomplet et terminer',
    'expectation-set': 'Résultat attendu enregistré', 'checkpoint-set': 'Point de contrôle enregistré', 'key-set': 'Dernière étape conservée', 'selection-cancelled': 'Sélection annulée',
    'no-error-set': 'Absence d’erreur ajoutée. Indiquez aussi un résultat correct à afficher.', 'secret-refused': 'Un champ sensible ne peut pas définir un résultat attendu.', 'unsupported-input': 'Certaines actions n’ont pas été entièrement enregistrées. Consultez les problèmes et recommencez l’enregistrement.', disconnected: 'Connexion à l’enregistrement perdue. Vérifiez la tâche dans l’hôte.',
    expectedPrompt: 'Contenu actuel : {value}\nQuel devrait être le contenu ?', checkpointPrompt: 'Que doit-on voir à cette étape ?', summary: 'Contrôles d’acceptation actuels', remaining: '{n} autres résultats attendus',
  },
  es: {
    recording: 'Grabando', picking: 'Elige un elemento · Esc para cancelar', stopped: 'Grabación finalizada', steps: '{n} pasos grabados',
    expectations: '{n} resultados esperados definidos', expectationOne: '1 resultado esperado definido', checkpoints: '{n} puntos de control', pins: '{n} pasos fijados', noExpectation: 'Sin resultado esperado',
    text: 'Texto esperado', value: 'Valor de entrada esperado', visible: 'Debe ser visible', hidden: 'Debe desaparecer', noError: 'Sin errores de página', checkpoint: 'Punto de control', pin: 'Conservar el paso anterior',
    finish: 'Finalizar grabación', more: 'Más comprobaciones', language: 'Idioma de la interfaz', collapse: 'Contraer la barra', expand: 'Expandir la barra', move: 'Mover a otra esquina', cancel: 'Cancelar selección',
    help: 'Reproduce el problema y marca el resultado correcto.', pickHelp: 'Elige el elemento que se comprobará. Este clic no activa la página.', checkpointHelp: 'Este punto conserva el estado actual antes y después de corregir.',
    missing: 'Falta un resultado positivo. Esta grabación no puede confirmar una corrección.', issues: '{n} problemas de grabación; esta grabación no sirve para verificar.', continue: 'Continuar grabando', incomplete: 'Conservar la grabación incompleta y finalizar',
    'expectation-set': 'Resultado esperado grabado', 'checkpoint-set': 'Punto de control grabado', 'key-set': 'Paso anterior fijado', 'selection-cancelled': 'Selección cancelada',
    'no-error-set': 'Se añadió la ausencia de errores. Marca también un resultado correcto.', 'secret-refused': 'Un campo sensible no puede ser un resultado esperado.', 'unsupported-input': 'Algunas acciones no se grabaron por completo. Revisa los problemas y vuelve a grabar.', disconnected: 'Se perdió la conexión de grabación. Revisa la tarea del entorno.',
    expectedPrompt: 'Contenido actual: {value}\n¿Cuál debería ser?', checkpointPrompt: '¿Qué debería mostrarse en este paso?', summary: 'Comprobaciones de aceptación', remaining: '{n} resultados esperados más',
  },
  'pt-BR': {
    recording: 'Gravando', picking: 'Escolha um elemento · Esc para cancelar', stopped: 'Gravação concluída', steps: '{n} etapas gravadas',
    expectations: '{n} resultados esperados definidos', expectationOne: '1 resultado esperado definido', checkpoints: '{n} pontos de controle', pins: '{n} etapas fixadas', noExpectation: 'Nenhum resultado esperado definido',
    text: 'Texto esperado', value: 'Valor de entrada esperado', visible: 'Deve estar visível', hidden: 'Deve desaparecer', noError: 'Sem erro na página', checkpoint: 'Ponto de controle', pin: 'Manter a etapa anterior',
    finish: 'Finalizar gravação', more: 'Mais verificações', language: 'Idioma da interface', collapse: 'Recolher a barra', expand: 'Expandir a barra', move: 'Mover para outro canto', cancel: 'Cancelar seleção',
    help: 'Reproduza o problema e marque o resultado correto.', pickHelp: 'Escolha o elemento a verificar. Este clique não aciona a página.', checkpointHelp: 'Este ponto mantém o estado atual antes e depois da correção.',
    missing: 'Falta um resultado positivo. Esta gravação não pode confirmar uma correção.', issues: '{n} problemas de gravação; esta gravação não pode ser usada na verificação.', continue: 'Continuar gravando', incomplete: 'Manter a gravação incompleta e finalizar',
    'expectation-set': 'Resultado esperado gravado', 'checkpoint-set': 'Ponto de controle gravado', 'key-set': 'Etapa anterior fixada', 'selection-cancelled': 'Seleção cancelada',
    'no-error-set': 'Ausência de erro adicionada. Marque também um resultado correto.', 'secret-refused': 'Um campo sensível não pode ser um resultado esperado.', 'unsupported-input': 'Algumas ações não foram gravadas por completo. Confira os problemas e grave novamente.', disconnected: 'A conexão da gravação foi perdida. Confira a tarefa no ambiente.',
    expectedPrompt: 'Conteúdo atual: {value}\nQual deveria ser?', checkpointPrompt: 'O que deve ser exibido nesta etapa?', summary: 'Verificações de aceitação', remaining: 'Mais {n} resultados esperados',
  },
};
const shortIssueMessages = {
  'zh-CN': '{n} 项录制问题', en: 'Recording issues: {n}', ja: '記録の問題 {n} 件', ko: '기록 문제 {n}개',
  de: 'Aufnahmeprobleme: {n}', fr: 'Problèmes : {n}', es: 'Problemas: {n}', 'pt-BR': 'Problemas: {n}',
};
for (const [language, issueShort] of Object.entries(shortIssueMessages)) messages[language].issueShort = issueShort;
const acknowledgementMessages = {
  'zh-CN': ['正在确认记录…', '尚未确认全部记录，请检查宿主任务后重试结束。'],
  en: ['Confirming recording…', 'Some recording events are unconfirmed. Check the host task, then try finishing again.'],
  ja: ['記録を確認中…', '未確認の記録があります。ホストのタスクを確認し、もう一度終了してください。'],
  ko: ['기록 확인 중…', '확인되지 않은 기록이 있습니다. 호스트 작업을 확인한 뒤 다시 종료하세요.'],
  de: ['Aufzeichnung wird bestätigt…', 'Einige Ereignisse sind unbestätigt. Host-Aufgabe prüfen und das Beenden erneut versuchen.'],
  fr: ['Confirmation de l’enregistrement…', 'Certains événements ne sont pas confirmés. Vérifiez la tâche dans l’hôte, puis réessayez de terminer.'],
  es: ['Confirmando la grabación…', 'Hay eventos sin confirmar. Revisa la tarea del entorno e intenta finalizar de nuevo.'],
  'pt-BR': ['Confirmando a gravação…', 'Há eventos não confirmados. Confira a tarefa no ambiente e tente finalizar novamente.'],
};
for (const [language, [syncing, syncFailed]] of Object.entries(acknowledgementMessages)) Object.assign(messages[language], { syncing, syncFailed });
const pickerLabels = {
  'zh-CN': '点选或按回车选择 · Esc 取消', en: 'Click or press Enter · Esc cancels', ja: 'クリックか Enter で選択 · Esc で取消',
  ko: '클릭 또는 Enter로 선택 · Esc로 취소', de: 'Klick oder Enter · Esc bricht ab', fr: 'Clic ou Entrée · Échap annule',
  es: 'Clic o Intro · Esc cancela', 'pt-BR': 'Clique ou Enter · Esc cancela',
};
for (const [language, picking] of Object.entries(pickerLabels)) messages[language].picking = picking;
const fieldLabels = {
  'zh-CN': '请选择输入框、文本域或下拉框。', en: 'Choose an input, text area or select menu.',
  ja: '入力欄か選択メニューを選んでください。', ko: '입력란이나 선택 메뉴를 고르세요.',
  de: 'Eingabefeld oder Auswahlliste wählen.', fr: 'Choisissez un champ ou une liste.',
  es: 'Elige un campo o una lista.', 'pt-BR': 'Escolha um campo ou uma lista.',
};
for (const [language, hint] of Object.entries(fieldLabels)) messages[language]['field-required'] = hint;
const readyLabels = {
  'zh-CN': '已有正向预期。核对下方条件后结束录制。', en: 'Positive check added. Review the checks before finishing.',
  ja: '肯定条件を設定しました。終了前に条件を確認してください。', ko: '긍정 조건이 설정됐습니다. 종료 전 확인하세요.',
  de: 'Positive Prüfung vorhanden. Vor dem Beenden prüfen.', fr: 'Contrôle positif ajouté. Vérifiez les conditions avant de terminer.',
  es: 'Comprobación positiva añadida. Revísala antes de terminar.', 'pt-BR': 'Verificação positiva adicionada. Confira antes de terminar.',
};
for (const [language, ready] of Object.entries(readyLabels)) messages[language].ready = ready;
const undoLabels = {
  'zh-CN': '撤销上次预期', en: 'Undo last check', ja: '直前の期待を元に戻す', ko: '마지막 기댓값 취소',
  de: 'Letzte Prüfung zurücknehmen', fr: 'Annuler le dernier contrôle',
  es: 'Deshacer última comprobación', 'pt-BR': 'Desfazer última verificação',
};
for (const [language, undo] of Object.entries(undoLabels)) messages[language].undo = undo;
export const TOOLBAR_LANGUAGES = Object.freeze(Object.keys(messages));

export function recordingToolbarState(steps, result, preferences, revision, stopped = false) {
  const checks = [result.expectation, ...result.also].filter(Boolean);
  return {
    revision, stopped, ...preferences, stepCount: steps.length,
    expectationCount: checks.length, positive: hasPositiveCheck(result),
    checkpointCount: steps.filter((step) => step.check).length, pinCount: steps.filter((step) => step.pinned).length,
    issueCount: result.captureIssues.length,
    checks: checks.slice(0, 5).map((check) => ({ kind: check.kind, ...(check.equals !== undefined ? { equals: String(check.equals).slice(0, 120) } : {}) })),
  };
}

// Prefer the saved location, then its horizontal or vertical mirror. Score
// actual overlap in CSS pixels when no corner clears a large focused target.
export function leastObscured(preferred, panel, focus, viewport) {
  const opposite = corner => (corner[0] === 't' ? 'b' : 't') + corner[1];
  const across = corner => corner[0] + (corner[1] === 'l' ? 'r' : 'l');
  let best = preferred;
  let score = Infinity;
  for (const corner of [preferred, across(preferred), opposite(preferred), opposite(across(preferred))]) {
    const x = corner[1] === 'l' ? 12 : viewport.width - panel.width - 12;
    const y = corner[0] === 't' ? 12 : viewport.height - panel.height - 12;
    const w = Math.min(x + panel.width, focus.right + 6) - Math.max(x, focus.left - 6);
    const h = Math.min(y + panel.height, focus.bottom + 6) - Math.max(y, focus.top - 6);
    if (w <= 0 || h <= 0) return corner;
    if (w * h < score) { best = corner; score = w * h; }
  }
  return best;
}

function installToolbar(i18n, symbols, symbolNotice, leastObscured) {
  if (window !== window.top) return;
  const mount = () => {
    if (document.getElementById('__buggps_toolbar') || !document.body) return;
    const host = document.createElement('div');
    host.id = '__buggps_toolbar';
    host.style.cssText = 'all:initial;position:fixed;right:12px;bottom:12px;z-index:2147483647;width:min(360px,calc(100vw - 24px));display:block;color-scheme:dark';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `${symbolNotice}<style>
      *{box-sizing:border-box}
      section{font:14px/1.45 system-ui,-apple-system,"Microsoft YaHei",sans-serif;color:#f4f9fa;background:#122529;
        border:1px solid #537074;border-radius:16px;box-shadow:0 8px 30px #0004;padding:12px;width:100%;
        overflow-wrap:anywhere;max-height:calc(100dvh - 24px);overflow:auto;overscroll-behavior:contain}
      header,.check-title,footer,summary,.brand strong{display:flex;align-items:center;gap:8px}
      .brand{flex:1;min-width:0}
      strong{font-size:15px}
      .brand strong{letter-spacing:-.25px}
      .brand strong:before{content:"";display:block;background:#ff9581;width:9px;height:9px;border-radius:50%;flex:none}
      section[data-state=ready] .brand strong:before{background:#64dfbe}
      section[data-state=issue] .brand strong:before{background:#ffcf72;border-radius:1px;transform:rotate(45deg)}
      section[data-state=stopped] .brand strong:before{background:#9ab2b6;border-radius:0}
      #status{display:block;color:#cee1e3;font-size:12px;margin-top:2px}
      button,select,summary{font:inherit;min-height:44px;border-radius:9px;cursor:pointer}
      button,select{color:inherit;background:#213a3f;border:1px solid #627d81;padding:8px}
      button{min-width:44px;overflow-wrap:anywhere}
      button:hover,summary:hover{background:#324e54}
      :focus-visible{outline:3px solid #9ce8ff;outline-offset:2px}
      button[aria-pressed=true]{background:#255a55;border-color:#85ddc9}
      :disabled{opacity:.6;cursor:default}
      select{max-width:110px;width:110px}
      #collapse,#finish-mini,#cancel-mini,#move-mini{flex:0 0 44px;width:44px;font-size:18px}
      p{margin:6px 0}
      .hint,.counts{font-size:13px;color:#c2d7db}
      .grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:8px 0}
      #capture-actions button{display:flex;align-items:center;justify-content:center;gap:6px;font-weight:650;color:#dafff2;background:#18453e;border-color:#4f9c8b}
      #capture-actions button:hover{background:#235d53}
      svg{flex:none}
      summary{font-size:13px;padding:6px;color:#cde6e7;list-style:none;gap:6px}
      summary::-webkit-details-marker{display:none}
      summary svg:last-child{margin-left:auto}
      details[open] summary svg:last-child{transform:rotate(90deg)}
      #checks{font-size:13px;border-top:1px solid #365054;margin-top:4px;padding-top:4px}
      .check-title{justify-content:space-between}
      .check-title strong{min-width:0}
      #undo{max-width:56%;padding:3px 5px;background:none;color:#98e4d6;text-decoration:underline;text-underline-offset:3px;border:0}
      #undo:hover{background:#314c50}
      ul{list-style:none;padding:0;margin:6px 0}
      li{display:flex;align-items:start;gap:6px;color:#dbfcf4}
      li svg{color:#7be5c0}
      .notice{color:#c9effe}
      #issues,#warning{border:1px solid #e6ae48;border-radius:8px;background:#382b14;color:#ffe3a1;padding:8px;font-size:13px}
      #warning .grid{grid-template-columns:1fr}
      footer{margin-top:8px;align-items:stretch}
      footer button{flex:1}
      #finish,#finish-mini{background:#a0ebd7;color:#0b322b;border-color:transparent;font-weight:700}
      section:not([data-state=ready]) :is(#finish,#finish-mini){background:#244247;color:#eefafb;border-color:#709498}
      section[data-state=issue] :is(#finish,#finish-mini){color:#ffde96;border-color:#cb9b53}
      #finish:hover,#finish-mini:hover{background:#bef6e8}
      #incomplete{background:#762d35;border-color:#e2999f}
      #incomplete:hover{background:#903945}
      @media(forced-colors:active){button,select,#capture-actions button,#finish,#finish-mini{border:1px solid ButtonText}:focus-visible{outline-color:Highlight}}
      #preview{position:fixed;pointer-events:none;border:3px solid #00b68c;outline:2px solid #10302a;border-radius:6px}
      [hidden]{display:none!important}
      @media(max-width:400px){header:has(select:not([hidden])){display:grid;grid-template-columns:minmax(0,1fr) auto auto}header:has(select:not([hidden])) .brand{grid-column:1/-1}header select{width:100%;max-width:none}}
    </style>
    <div id="preview" aria-hidden="true" hidden></div>
    <section aria-label="BugGPS"><header><div class="brand"><strong>BugGPS</strong><span id="status" role="status" aria-live="polite" aria-atomic="true"></span></div><select id="language"><option value="zh-CN">简体中文</option><option value="en">English</option><option value="ja">日本語</option><option value="ko">한국어</option><option value="de">Deutsch</option><option value="fr">Français</option><option value="es">Español</option><option value="pt-BR">Português (BR)</option></select><button id="move-mini" hidden></button><button id="cancel-mini" hidden>×</button><button id="finish-mini" hidden>■</button><button id="collapse" aria-controls="body" aria-expanded="true">⌄</button></header>
      <div id="body"><p id="help" class="hint"></p><div id="capture-actions" class="grid"><button data-k="text">${symbols.plus}<span></span></button><button data-k="visible">${symbols.review}<span></span></button></div>
      <details id="extra-controls"><summary>${symbols.dots}<span id="more"></span>${symbols.next}</summary><div class="grid"><button data-k="value"></button><button data-k="hidden"></button><button data-k="no-page-error"></button><button data-k="checkpoint"></button><button id="pin"></button><button id="move"></button></div></details>
      <div id="checks"><div class="check-title"><strong id="summary"></strong><button id="undo" hidden></button></div><p id="expectations"></p><ul id="check-list"></ul><p id="remaining" class="hint" hidden></p><p id="counts" class="counts"></p></div>
      <p id="notice" class="notice" hidden></p><button id="keep-unsynced" hidden></button><p id="issues" role="alert" hidden></p>
      <div id="warning" role="alert" hidden><p id="missing"></p><div class="grid"><button id="continue"></button><button id="incomplete"></button></div></div>
      <footer id="actions-footer"><button id="cancel" hidden></button><button id="finish"></button></footer></div>
    </section>`;
    document.documentElement.appendChild(host);
    const el = (id) => root.getElementById(id);
    let state = { revision: -1, language: 'zh-CN', collapsed: false, corner: 'br', stepCount: 1, expectationCount: 0, checkpointCount: 0, pinCount: 0, issueCount: 0, positive: false, checks: [], stopped: false };
    let notice = null;
    let warning = false;
    let finishing = false;
    let undoing = false;
    let pickerCollapsed = false;
    let preferenceRequest = 0;
    const newDocumentId = () => globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
    let documentId = newDocumentId();
    window.__buggpsToolbarDocumentId = documentId;
    let documentReady;
    let submissionFailed = false;
    const pendingSubmissions = new Set();
    const pendingPreferences = new Map();
    const kindKey = (kind) => ({ 'no-page-error': 'noError' }[kind] ?? kind);
    const tr = (key, args = {}) => {
      const value = (i18n[state.language] ?? i18n.en)[key] ?? i18n.en[key] ?? key;
      return value.replace(/\{(\w+)\}/g, (_, name) => String(args[name] ?? ''));
    };
    const text = (node, value) => { if (node.textContent !== value) node.textContent = value; };
    const label = (node, key) => { const value = tr(key); text(node.querySelector('span') ?? node, value); node.title = value; };
    let temporaryCorner;
    const position = () => {
      const corner = temporaryCorner ?? state.corner;
      const left = corner.endsWith('l'); const top = corner.startsWith('t');
      host.style.left = left ? '12px' : ''; host.style.right = left ? '' : '12px';
      host.style.top = top ? '12px' : ''; host.style.bottom = top ? '' : '12px';
    };
    document.addEventListener('focusin', event => {
      if (event.target === host || !(event.target instanceof Element)) return;
      const target = event.target;
      requestAnimationFrame(() => {
        if (target !== document.activeElement || !target.isConnected || state.stopped) return;
        temporaryCorner = leastObscured(state.corner, host.getBoundingClientRect(),
          target.getBoundingClientRect(), { width: innerWidth, height: innerHeight });
        position();
      });
    }, true);
    const preview = el('preview');
    window.__buggpsPreviewTarget = target => {
      preview.hidden = true;
      if (!target || !window.__buggpsPickKind) return;
      const box = target.getBoundingClientRect();
      if (!box.width || !box.height) return;
      Object.assign(preview.style, {
        left: box.left - 3 + 'px', top: box.top - 3 + 'px', width: box.width + 6 + 'px', height: box.height + 6 + 'px',
      });
      preview.hidden = false;
    };
    window.addEventListener('resize', () => { preview.hidden = true; });
    const render = () => {
      const picking = Boolean(window.__buggpsPickKind);
      if (!picking) preview.hidden = true;
      const status = state.stopped ? tr('stopped') : finishing ? tr('syncing') : picking ? tr('picking') : state.issueCount ? tr('issueShort', { n: state.issueCount }) : notice ? tr(notice) : tr('recording');
      text(el('status'), status + ' · ' + tr('steps', { n: state.stepCount }));
      const section = root.querySelector('section');
      section.lang = state.language;
      section.dataset.state = state.stopped ? 'stopped' : warning || state.issueCount ? 'issue' : state.positive ? 'ready' : 'recording';
      el('language').value = state.language;
      el('language').setAttribute('aria-label', tr('language'));
      el('language').hidden = state.collapsed;
      el('body').hidden = state.collapsed;
      el('collapse').setAttribute('aria-label', tr(state.collapsed ? 'expand' : 'collapse'));
      el('collapse').title = tr(state.collapsed ? 'expand' : 'collapse');
      el('collapse').setAttribute('aria-expanded', String(!state.collapsed));
      const move = el('move-mini');
      move.hidden = !state.collapsed;
      move.title = tr('move');
      move.setAttribute('aria-label', move.title);
      text(move, (temporaryCorner ?? state.corner).startsWith('t') ? '↓' : '↑');
      el('keep-unsynced').hidden = warning || notice !== 'syncFailed' || state.stopped;
      label(el('keep-unsynced'), 'incomplete');
      text(el('collapse'), state.collapsed ? '⌃' : '⌄');
      for (const id of ['finish-mini', 'cancel-mini']) {
        const cancel = id === 'cancel-mini';
        el(id).hidden = !state.collapsed || cancel && !picking;
        el(id).setAttribute('aria-label', tr(cancel ? 'cancel' : 'finish'));
        el(id).title = tr(cancel ? 'cancel' : 'finish');
      }
      const help = picking ? (window.__buggpsPickKind === 'checkpoint' ? 'checkpointHelp' : 'pickHelp')
        : state.positive && !state.issueCount ? 'ready' : state.expectationCount && !state.positive ? 'missing' : 'help';
      text(el('help'), warning ? '' : tr(help));
      for (const id of ['help', 'capture-actions', 'extra-controls', 'checks', 'actions-footer']) el(id).hidden = warning;
      for (const button of root.querySelectorAll('button[data-k]')) {
        label(button, kindKey(button.dataset.k));
        button.setAttribute('aria-pressed', String(window.__buggpsPickKind === button.dataset.k));
      }
      for (const id of ['more', 'summary', 'pin', 'move', 'finish', 'continue', 'incomplete', 'cancel']) label(el(id), id === 'pin' ? 'pin' : id);
      el('cancel').hidden = !picking;
      text(el('expectations'), state.expectationCount ? tr(state.expectationCount === 1 ? 'expectationOne' : 'expectations', { n: state.expectationCount }) : tr('noExpectation'));
      const entries = state.checks.map((check) => tr(kindKey(check.kind)) + (check.equals === undefined ? '' : ': ' + check.equals));
      if (el('check-list').dataset.value !== JSON.stringify(entries)) {
        el('check-list').replaceChildren(...entries.map((entry) => { const item = document.createElement('li'); item.innerHTML = symbols.check; item.append(document.createTextNode(entry)); return item; }));
        el('check-list').dataset.value = JSON.stringify(entries);
      }
      el('remaining').hidden = state.expectationCount <= entries.length;
      text(el('remaining'), tr('remaining', { n: state.expectationCount - entries.length }));
      text(el('counts'), tr('checkpoints', { n: state.checkpointCount }) + ' · ' + tr('pins', { n: state.pinCount }));
      el('issues').hidden = !state.issueCount || warning;
      text(el('issues'), tr('issues', { n: state.issueCount }));
      el('notice').hidden = !notice || warning || ['expectation-set', 'checkpoint-set', 'key-set', 'no-error-set'].includes(notice);
      if (notice) text(el('notice'), tr(notice));
      el('warning').hidden = !warning;
      text(el('missing'), warning ? tr(state.issueCount ? 'unsupported-input' : 'missing') : '');
      position();
      for (const control of root.querySelectorAll('button,select')) control.disabled = state.stopped || finishing;
      label(el('undo'), 'undo');
      el('undo').hidden = !state.canUndo;
      el('undo').disabled = undoing || picking || state.stopped || finishing;
      el('pin').disabled = state.stopped || finishing || state.stepCount <= 1;
    };
    const update = (view) => {
      if (!view || !Number.isInteger(view.revision) || view.revision < state.revision) return;
      if (view.stepCount !== state.stepCount) notice = null;
      state = { ...state, ...view };
      for (const [key, pending] of pendingPreferences) state[key] = pending.value;
      window.__buggpsToolbarState = state;
      render();
    };
    const submit = (event) => {
      const preference = event.type === 'toolbar';
      const request = preference ? ++preferenceRequest : null;
      if (preference) event = { ...event, documentId, sequence: request };
      const keys = preference ? ['language', 'collapsed', 'corner'].filter((key) => key in event) : [];
      for (const key of keys) pendingPreferences.set(key, { request, value: event[key] });
      const clearPreferences = () => {
        for (const key of keys) if (pendingPreferences.get(key)?.request === request) pendingPreferences.delete(key);
      };
      const send = async () => {
        try {
          if (preference && !await documentReady) throw new Error('Toolbar page registration failed');
          const view = await window.__buggpsRecord(event);
          clearPreferences(); update(view); return true;
        } catch {
          clearPreferences(); submissionFailed = true; notice = 'disconnected'; render(); return false;
        }
      };
      // Each preference is acknowledged independently; a delayed reply cannot block the next choice.
      const completed = send();
      pendingSubmissions.add(completed);
      void completed.then(() => pendingSubmissions.delete(completed));
      return completed;
    };
    window.__buggpsUpdateToolbar = update;
    window.__buggpsSelectionChanged = render;
    window.__buggpsFormatMessage = tr;
    window.__buggpsToast = (code) => {
      if (pickerCollapsed && ['expectation-set', 'checkpoint-set', 'selection-cancelled', 'secret-refused', 'field-required'].includes(code)) {
        pickerCollapsed = false; state.collapsed = false;
        void submit({ type: 'toolbar', collapsed: false });
      }
      notice = code; render();
      if (['expectation-set', 'checkpoint-set', 'selection-cancelled', 'secret-refused', 'field-required'].includes(code)) window.__buggpsRestoreApplicationFocus?.();
    };
    const closeChoices = () => {
      root.querySelector('details').open = false;
      if (window.__buggpsPickKind) el(state.collapsed ? 'cancel-mini' : 'cancel').focus({ preventScroll: true });
      else if (!window.__buggpsRestoreApplicationFocus?.()) root.querySelector('button[data-k="text"]').focus({ preventScroll: true });
    };
    const cancelPick = () => { window.__buggpsCancelPick?.(); render(); };
    for (const id of ['cancel', 'cancel-mini']) el(id).addEventListener('click', cancelPick);
    const finish = async (incomplete = false, keepUnsynced = false) => {
      if (state.stopped || finishing) return;
      if (window.__buggpsPickKind) window.__buggpsCancelPick?.();
      finishing = true; render();
      let timer;
      try {
        const acknowledged = (async () => {
          await window.__buggpsFlushRecording?.();
          const completed = await Promise.all([...pendingSubmissions]);
          if (submissionFailed || completed.some((ok) => !ok)) throw new Error('Toolbar acknowledgement failed');
          return window.__buggpsGetState();
        })();
        try { update(await Promise.race([acknowledged, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Recording acknowledgement timed out')), 3000); })])); }
        catch {
          if (!incomplete) {
            notice = 'syncFailed';
            if (state.collapsed) {
              state.collapsed = false;
              void submit({ type: 'toolbar', collapsed: false });
            }
            return;
          }
          keepUnsynced = true;
        }
        if (keepUnsynced) {
          if (!await submit({ type: 'capture-issue', code: 'recording-connection', message: 'Recording events were not fully acknowledged before finishing; this draft is incomplete.' })) return;
        }
        if (!incomplete && (!state.positive || state.issueCount)) {
          warning = true; state.collapsed = false;
          await submit({ type: 'toolbar', collapsed: false }); return;
        }
        window.__buggpsPickKind = null;
        warning = false;
        await submit({ type: 'stop' });
      } finally {
        clearTimeout(timer);
        finishing = false; render();
        if (warning && !state.collapsed) el('continue').focus();
      }
    };
    for (const id of ['finish', 'finish-mini']) el(id).addEventListener('click', () => void finish());
    el('incomplete').addEventListener('click', () => void finish(true));
    el('keep-unsynced').addEventListener('click', () => void finish(true, true));
    el('continue').addEventListener('click', () => { warning = false; render(); el('capture-actions').querySelector('button').focus(); });
    el('collapse').addEventListener('click', () => { pickerCollapsed = false; state.collapsed = !state.collapsed; render(); void submit({ type: 'toolbar', collapsed: state.collapsed }); });
    const changeLanguage = () => {
      const language = el('language').value;
      if (!i18n[language] || language === state.language && !submissionFailed) return;
      state.language = language;
      void submit({ type: 'toolbar', language });
      render();
    };
    el('language').addEventListener('input', changeLanguage);
    el('language').addEventListener('change', changeLanguage);
    // A bottom sheet or a fixed submit button can remain underneath even
    // the compact picker. Jump directly to the opposite vertical edge.
    el('move-mini').addEventListener('click', () => {
      const current = temporaryCorner ?? state.corner;
      state.corner = (current.startsWith('t') ? 'b' : 't') + current[1];
      temporaryCorner = undefined;
      render();
      void submit({ type: 'toolbar', corner: state.corner });
    });
    el('move').addEventListener('click', () => { const corners = ['br', 'bl', 'tl', 'tr']; state.corner = corners[(corners.indexOf(temporaryCorner ?? state.corner) + 1) % corners.length]; temporaryCorner = undefined; render(); void submit({ type: 'toolbar', corner: state.corner }); });
    el('undo').addEventListener('click', async () => {
      if (!state.canUndo || undoing || finishing || state.stopped) return;
      undoing = true; notice = null; render();
      await submit({ type: 'undo-expectation', checkRevision: state.checkRevision, documentId });
      undoing = false; render();
      if (!finishing && !state.stopped && !document.activeElement?.matches('input,textarea,button,a,select,[contenteditable]')) {
        (state.canUndo ? el('undo') : root.querySelector('button[data-k="text"]')).focus();
      }
    });
    el('pin').addEventListener('click', () => { void submit({ type: 'pin' }); notice = 'key-set'; render(); closeChoices(); });
    for (const button of root.querySelectorAll('button[data-k]')) button.addEventListener('click', () => {
      notice = null; warning = false;
      if (button.dataset.k === 'no-page-error') {
        window.__buggpsPickKind = null; void submit({ type: 'expect', expectation: { kind: 'no-page-error' } }); notice = state.positive ? 'expectation-set' : 'no-error-set';
      } else {
        window.__buggpsPickKind = button.dataset.k;
        pickerCollapsed = !state.collapsed;
        state.collapsed = true;
        void submit({ type: 'toolbar', collapsed: true });
      }
      render();
      closeChoices();
    });
    render();
    update(window.__buggpsToolbarState);
    const registerDocument = () => {
      const id = documentId;
      return Promise.resolve(window.__buggpsGetState({ documentId: id })).then((view) => {
        if (view?.registeredDocumentId !== id) throw new Error('Toolbar page registration was superseded');
        if (id === documentId) update(view);
        return true;
      }).catch(() => { notice = 'disconnected'; render(); return false; });
    };
    documentReady = registerDocument();
    window.addEventListener('pageshow', (event) => {
      if (!event.persisted) return;
      documentId = newDocumentId();
      window.__buggpsToolbarDocumentId = documentId;
      pendingPreferences.clear();
      documentReady = registerDocument();
    });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true }); else mount();
}

export const TOOLBAR_SCRIPT = '(' + installToolbar.toString() + ')(' + [messages, symbols, symbolNotice].map(value => JSON.stringify(value)).join(',') + ',' + leastObscured.toString() + ');';
