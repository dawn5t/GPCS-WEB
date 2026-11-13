import { assistantDisplayValue } from './researchAssistant.js';
import { safeContentUrl } from './safeRichText.js';

// Data fields remain literal text even when inserted into Markdown tables.
function literal(value) {
  return String(value).replace(/&/g, '&amp;').replace(/([\\`*_{}\[\]()#+.!|<>-])/g, '\\$1').replace(/\r?\n/g, '<br>');
}

export function assistantAnswerMarkdown(answer, { t, sourceUrl = (source, section) => `/${source.entityType}/${source.entityId}${section === 'records' ? '#experiment-records' : ''}` }) {
  const value = item => literal(item === null ? t('unknown') : assistantDisplayValue(item, t('missing')));
  const sources = answer.sources || [];
  const brief = answer.partExperiments;
  const link = (source, label, section) => {
    const text = literal(label);
    if (!source) return text;
    const url = safeContentUrl(sourceUrl(source, section), { allowRelative: true }).replace(/\(/g, '%28').replace(/\)/g, '%29');
    return url ? `[${text}](${url})` : text;
  };
  const notices = answer.notices || [];
  const codes = new Set(notices.map(notice => notice.code));
  const hints = [];
  const addHint = text => { if (text && !hints.includes(text)) hints.push(text); };
  const incomplete = Object.values(answer.coverage || {}).some(group => group?.hasMore || group?.indexPartial);
  if (incomplete || codes.has('partial_coverage')) addHint(t(brief ? 'partialAssociations' : 'partialData'));
  if (codes.has('index_changed') || codes.has('record_identity_missing') || codes.has('relationship_reread')) addHint(t('changedAssociations'));
  if (brief && (codes.has('model_unavailable') || codes.has('evidence_limit'))) addHint(t('briefUnavailable'));
  for (const notice of notices) {
    if (['snapshot_limit', 'partial_coverage', 'index_changed', 'record_identity_missing', 'relationship_reread'].includes(notice.code)) continue;
    if (brief && ['model_unavailable', 'evidence_limit', 'missing_measurements', 'missing_value'].includes(notice.code)) continue;
    addHint(notice.text);
  }

  const verifiedSource = (type, id) => sources.find(source =>
    source.entityType === type && source.entityId === id && source.sourceId === type + ':' + id);
  const overview = answer.partOverview;
  if (overview) {
    const part = verifiedSource('part', overview.partId);
    if (!part) return t('invalidAnswer');
    const strength = overview.strength;
    let displayStrength = t('missing');
    if (strength?.value != null) {
      const unit = strength.unit === '' ? literal(t('missingUnit')) : value(strength.unit);
      displayStrength = `${value(strength.value)} ${unit}`;
      if (strength.selectionOutcome === 'first-valid-default') displayStrength += `（${t('overviewStrengthOutcome.' + strength.selectionOutcome)}）`;
    } else if (strength) displayStrength = t('overviewStrengthOutcome.' + strength.selectionOutcome);
    const rows = [
      `- ${t('partNumber')}：${link(part, part.entityId)}`,
      `- ${t('partType')}：${value(overview.functionality ?? undefined)}`,
      `- ${t('overviewSequenceLength')}：${overview.sequenceLength == null ? t('missing') : value(overview.sequenceLength) + ' bp'}`,
      `- ${t('overviewStrength')}：${displayStrength}`,
    ];
    if (overview.noteExcerpt) rows.push(`- ${t('overviewNote')}：${value(overview.noteExcerpt)}`);
    return [`## ${t('partOverviewTitle')} ${literal(part.label)}`, rows.join('\n'), ...hints.map(hint => `> ${literal(hint)}`)].join('\n\n');
  }

  if (brief) {
    const part = verifiedSource('part', brief.partId);
    if (!part || !Array.isArray(brief.experiments)) return t('invalidAnswer');
    const rows = [];
    const seen = new Set();
    for (const association of brief.experiments) {
      const source = verifiedSource('experiment', association.experimentId);
      if (!source || !association.relationshipKinds?.length || association.relationshipKinds.some(kind => !['direct-records', 'context-records'].includes(kind))) return t('invalidAnswer');
      if (seen.has(source.entityId)) continue;
      seen.add(source.entityId);
      rows.push(`| ${link(source, source.entityId)} | ${link(source, source.label)} | ${literal(association.relationshipKinds.map(kind => t('briefRelationship.' + kind)).join('、'))} | ${link(source, t('viewMeasurements'), 'records')} |`);
    }
    const lines = [`## ${t('part')} ${literal(part.label)}（part ${literal(part.entityId)}）${t('associatedExperiments')}`];
    if (rows.length) lines.push(`| ${['experimentNumber', 'experimentName', 'relationshipTitle', 'measurementData'].map(t).join(' | ')} |\n| --- | --- | --- | --- |\n${rows.join('\n')}`);
    else lines.push(t('noVerifiedExperiments'));
    lines.push(`## ${t('explanation')}`);
    if (answer.summary) lines.push(answer.summary);
    for (const hint of hints) {
      if (!(answer.summary || '').split('\n').some(line => line.replace(/^\s*[-*]\s*/, '').trim() === hint.trim())) lines.push(`- ${literal(hint)}`);
    }
    if (!answer.summary && !hints.length) lines.push(`- ${t(rows.length ? 'verifiedAssociationNote' : 'emptyAssociationNote')}`);
    return lines.join('\n\n');
  }

  const lines = [];
  if (answer.summary) {
    // Title-search lists are server-generated; method step Markdown remains verbatim.
    const summary = codes.has('method_title_match') ? answer.summary.replace(/\]\(\/method\/([1-9]\d*)\)/g, (_, id) => {
      const source = sources.find(item => item.entityType === 'method' && item.entityId === id && item.sourceId === `method:${id}`);
      const url = source ? safeContentUrl(sourceUrl(source), { allowRelative: true }).replace(/\(/g, '%28').replace(/\)/g, '%29') : '';
      return url ? `](${url})` : ']';
    }) : answer.summary;
    lines.push(summary);
  }
  else if (answer.presentation === 'measurements' && answer.facts?.length) {
    const columns = ['experiment', 'record', 'sample', 'measurement', 'value', 'unit'];
    const table = [`| ${columns.map(t).join(' | ')} |`, '| --- | --- | --- | --- | --- | --- |'];
    for (const fact of answer.facts) {
      const source = sources.find(item => item.entityType === 'experiment' && item.entityId === String(fact.experimentId) && fact.sourceIds?.includes(item.sourceId));
      const unit = fact.unit === '' ? literal(t('missingUnit')) : value(fact.unit);
      table.push(`| ${[link(source, fact.experimentId ?? t('missing')), value(fact.recordId), value(fact.sampleId), value(fact.measureName), value(fact.value), unit].join(' | ')} |`);
    }
    lines.push(`## ${t('verifiedMeasurements')}`, table.join('\n'));
  } else lines.push(t('status.' + answer.status));
  for (const hint of hints) lines.push(`> ${literal(hint)}`);
  if (sources.length) lines.push(`${t('sources')}：${sources.map(source => link(source, source.label)).join('，')}`);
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
