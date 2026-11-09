import { assistantDisplayValue, assistantEnvironmentText } from './researchAssistant.js';
import { safeContentUrl } from './safeRichText.js';

// Data fields remain literal text even when inserted into Markdown tables.
function literal(value) {
  return String(value).replace(/&/g, '&amp;').replace(/([\\`*_{}\[\]()#+.!|<>-])/g, '\\$1').replace(/\r?\n/g, '<br>');
}

export function assistantAnswerMarkdown(answer, { t, sourceUrl = source => `/${source.entityType}/${source.entityId}` }) {
  const value = item => literal(item === null ? t('unknown') : assistantDisplayValue(item, t('missing')));
  const environment = item => assistantEnvironmentText(item, { missing: t('missing'), unknown: t('unknown'), distribution: t('distribution') });
  const lines = [`## ${t('status.' + answer.status)}`];
  if (answer.summary) lines.push(answer.summary);
  for (const notice of answer.notices || []) lines.push(`> ${literal(notice.text)}`);
  const coverage = Object.entries(answer.coverage || {}).filter(([, group]) => group);
  if (coverage.length) {
    lines.push(`### ${t('coverageTitle')}`);
    for (const [kind, group] of coverage) {
      lines.push(`- ${t('coverage.' + kind)}: ${group.loaded} / ${group.total ?? t('unknown')}${group.hasMore || group.indexPartial ? ` (${t('incomplete')})` : ''}`);
    }
  }
  for (const detail of answer.experimentDetails || []) {
    lines.push(`### ${literal(detail.name || t('experiment'))} #${literal(detail.experimentId)}`);
    lines.push(`**${t('globalEnvironment')}**\n\n${environment(detail.globalEnvironment).split('\n').map(row => `- ${literal(row)}`).join('\n')}`);
  }
  if (answer.facts?.length) {
    const columns = ['experiment', 'record', 'sample', 'measurement', 'value', 'unit', 'context', 'part', 'relationshipTitle', 'recordEnvironment', 'sources'];
    lines.push(`### ${t('measurement')}`);
    const table = [`| ${columns.map(t).join(' | ')} |`, `| ${columns.map(() => '---').join(' | ')} |`];
    for (const fact of answer.facts) {
      const fields = [value(fact.experimentId), value(fact.recordId), value(fact.sampleId), value(fact.measureName), value(fact.value), literal(fact.unit || t('missingUnit')), value(fact.contextId), literal((fact.partIds || []).join(', ')), literal((fact.relationshipKinds || []).map(kind => t('relationship.' + kind)).join(', ')), literal(environment(fact.recordEnvironment)), literal((fact.sourceIds || []).join(', '))];
      table.push(`| ${fields.join(' | ')} |`);
    }
    lines.push(table.join('\n'));
  }
  if (answer.sources?.length) {
    lines.push(`### ${t('sources')}`);
    for (const source of answer.sources) {
      const label = literal(`${source.sourceId}: ${source.label}`);
      const url = safeContentUrl(sourceUrl(source), { allowRelative: true }).replace(/\(/g, '%28').replace(/\)/g, '%29');
      lines.push(url ? `- [${label}](${url})` : `- ${label}`);
    }
  }
  return lines.join('\n\n');
}

export async function copyAssistantMarkdown(text, { clipboard = globalThis.navigator?.clipboard, document = globalThis.document } = {}) {
  if (clipboard?.writeText) {
    try { await clipboard.writeText(text); return true; } catch { /* HTTP pages may require selection-based copying. */ }
  }
  if (!document?.body || !document.execCommand) return false;
  const active = document.activeElement;
  const selection = typeof active?.selectionStart === 'number' ? [active.selectionStart, active.selectionEnd] : null;
  const input = document.createElement('textarea');
  input.value = text;
  input.readOnly = true;
  input.style.cssText = 'position:fixed;left:-10000px;top:0';
  document.body.append(input);
  try {
    input.select();
    return document.execCommand('copy') === true;
  } catch { return false; }
  finally {
    input.remove();
    active?.focus({ preventScroll: true });
    if (selection) active.setSelectionRange(...selection);
  }
}
