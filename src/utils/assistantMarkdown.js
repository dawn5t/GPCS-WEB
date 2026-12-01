import { queryProjection, appliedQueryText } from './assistantProjection.js';
import { assistantDisplayValue } from './researchAssistant.js';
import { safeContentUrl } from './safeRichText.js';

// Data fields remain literal text even when inserted into Markdown tables.
function literal(value) {
  return String(value).replace(/&/g, '&amp;').replace(/([\\`*_{}\[\]()#+.!|<>-])/g, '\\$1').replace(/\r?\n/g, '<br>');
}

function answerMarkdown(answer, { t, sourceUrl = (source, section) => `/${source.entityType}/${source.entityId}${section === 'records' ? '#experiment-records' : ''}` }) {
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
  // Only server-generated method lists are rewritten; step Markdown is verbatim.
  const methodLinks = summary => summary.replace(/\]\(\/method\/([1-9]\d*)\)/g, (_, id) => {
    const source = verifiedSource('method', id);
    const url = source ? safeContentUrl(sourceUrl(source), { allowRelative: true }).replace(/\(/g, '%28').replace(/\)/g, '%29') : '';
    return url ? `](${url})` : ']';
  });
  const afterTable = answer.display?.sourcePlacement === 'afterTable';
  const tableLink = afterTable ? (_source, label) => literal(label) : link;
  const sourceList = [];
  const requestedColumns = answer.display?.columns;
  const columns = afterTable ? requestedColumns?.filter(column => column !== 'source') : requestedColumns;
  const showSearchBackground = !answer.experimentSearch || !columns?.length || columns.includes('matchingConditions');
  const readingsWithoutLinks = !brief && !answer.experimentSearch && answer.facts?.length && columns?.length
    && !columns.some(column => ['experimentId', 'name', 'source'].includes(column));
  if ((afterTable || readingsWithoutLinks) && sources.length) {
    const links = [];
    for (const source of sources) {
      if (verifiedSource(source.entityType, source.entityId) !== source) return t('invalidAnswer');
      if (!showSearchBackground && source.entityType === 'context') continue;
      const records = !brief && !answer.experimentSearch && answer.facts?.length && source.entityType === 'experiment';
      links.push('- ' + link(source, source.label, records ? 'records' : undefined));
    }
    if (links.length) sourceList.push(`**${t('sources')}**\n\n${links.join('\n')}`);
  }
  const projection = queryProjection(answer, { columns, t, literal, value, link: tableLink, verifiedSource, sourceList });
  if (projection !== null) return projection;
  const registration = answer.experimentMethod;
  if (registration) {
    const experiment = verifiedSource('experiment', registration.experimentId);
    if (!experiment) return t('invalidAnswer');
    const lines = [`## ${t('registeredMethod')}`, `${t('experiment')}: ${link(experiment, experiment.label)}`];
    if (registration.registrationState === 'verified') {
      const method = verifiedSource('method', registration.methodId);
      if (!method || method.label !== registration.methodName) return t('invalidAnswer');
      lines.push(`${t('method')} ${literal(registration.methodId)}: ${link(method, registration.methodName)}`);
    } else if (registration.registrationState === 'unregistered') lines.push(t('unregisteredMethod'));
    else if (registration.registrationState === 'unavailable') lines.push(t('registeredMethodUnavailable'));
    else return t('invalidAnswer');
    const fieldIssue = answer.display?.columnIssues?.find(issue => issue.entityType === 'experiment'
      && issue.entityId === registration.experimentId && issue.recordId == null && issue.column === 'methodId');
    if (fieldIssue) lines.push(`${t('registeredMethodValue')}: ${literal(t('columnState.' + fieldIssue.state))}`);
    for (const hint of hints) lines.push(`> ${literal(hint)}`);
    return lines.join('\n\n');
  }
  const search = answer.experimentSearch;
  if (search) {
    const rows = [];
    const seen = new Set();
    for (const item of search.items) {
      const experiment = verifiedSource('experiment', item.experimentId);
      if (!experiment) return t('invalidAnswer');
      if (seen.has(item.experimentId)) continue;
      seen.add(item.experimentId);
      const contexts = item.contextIds.map(id => {
        const source = verifiedSource('context', id);
        return tableLink(source, source?.label ?? id);
      });
      // A short preview links to the full experiment records instead of repeating a host per measurement.
      const records = item.recordIds.slice(0, 3).map(id => tableLink(experiment, id, 'records'));
      if (item.recordIds.length > 3) records.push(tableLink(experiment, `${t('moreMatchingRecords')}: ${item.recordIds.length - 3}`, 'records'));
      const conditionGroups = new Map();
      for (const condition of item.conditions) {
        const key = JSON.stringify([condition.name, condition.value, condition.unit, condition.scope]);
        if (!conditionGroups.has(key)) conditionGroups.set(key, { condition, records: [] });
        const ids = conditionGroups.get(key).records;
        if (condition.recordId != null && !ids.includes(condition.recordId)) ids.push(condition.recordId);
      }
      const conditions = [...conditionGroups.values()].map(({ condition, records: ids }) => {
        const unit = condition.scope === 'context' || condition.unit == null ? '' : condition.unit === '' ? ` ${literal(t('missingUnit'))}` : ` ${value(condition.unit)}`;
        const scope = t('conditionScope.' + condition.scope);
        const record = ids.length === 1 ? ` ${literal(ids[0])}` : ids.length ? ` ${t('matchingRecordCount')}: ${ids.length}` : '';
        return `${literal(condition.name)}: ${value(condition.value)}${unit} (${scope}${record})`;
      });
      const method = item.methodId == null ? t('unregisteredMethod') : tableLink(verifiedSource('method', item.methodId), `${t('method')} ${item.methodId}`);
      rows.push(`| ${tableLink(experiment, `${item.experimentId} ${item.name}`)} | ${[...contexts, ...records].join('<br>') || t('missing')} | ${conditions.join('<br>') || t('missing')} | ${method} |`);
    }
    const lines = [`## ${t('matchedExperiments')}`];
    if (search.queryId) lines.push(`${t('shownExperiments')}: ${rows.length}${search.coverage.total == null ? '' : ` / ${search.coverage.total}`}`);
    if (rows.length) lines.push(`| ${['experiment', 'matchingRecords', 'matchingConditions', 'registeredMethod'].map(t).join(' | ')} |\n| --- | --- | --- | --- |\n${rows.join('\n')}`);
    else lines.push(t('noVerifiedExperiments'));
    if (!search.coverage.complete) addHint(t('partialData'));
    lines.push(...sourceList);
    if (answer.summary || hints.length || search.methodsRequested) lines.push(`## ${t('explanation')}`);
    if (search.queryId && search.methodsRequested) {
      const methods = new Map();
      for (const item of search.items) {
        if (item.methodId == null) continue;
        if (!methods.has(item.methodId)) methods.set(item.methodId, []);
        methods.get(item.methodId).push(item.experimentId);
      }
      for (const [id, experiments] of methods) {
        const method = verifiedSource('method', id);
        lines.push(`- ${link(method, method?.label ?? `${t('method')} ${id}`)}: ${experiments.map(experimentId => link(verifiedSource('experiment', experimentId), experimentId)).join('、')}`);
      }
    } else if (answer.summary) lines.push(methodLinks(answer.summary));
    for (const hint of hints) lines.push(`- ${literal(hint)}`);
    return lines.join('\n\n');
  }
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
    if (brief.coverage?.complete === false) addHint(t('partialAssociations'));
    const part = verifiedSource('part', brief.partId);
    if (!part || !Array.isArray(brief.experiments)) return t('invalidAnswer');
    const rows = [];
    const seen = new Set();
    for (const association of brief.experiments) {
      const source = verifiedSource('experiment', association.experimentId);
      if (!source || !association.relationshipKinds?.length || association.relationshipKinds.some(kind => !['direct-records', 'context-records'].includes(kind))) return t('invalidAnswer');
      if (seen.has(source.entityId)) continue;
      seen.add(source.entityId);
      const cells = [tableLink(source, source.entityId), tableLink(source, source.label)];
      if (answer.responseStyle !== 'ids_names') {
        cells.push(literal(association.relationshipKinds.map(kind => t('briefRelationship.' + kind)).join('、')));
        if (!afterTable) cells.push(link(source, t('viewMeasurements'), 'records'));
      }
      rows.push(`| ${cells.join(' | ')} |`);
    }
    const lines = [`## ${t('part')} ${literal(part.label)}（part ${literal(part.entityId)}）${t('associatedExperiments')}`];
    const columns = ['experimentNumber', 'experimentName'];
    if (answer.responseStyle !== 'ids_names') columns.push('relationshipTitle', ...(!afterTable ? ['measurementData'] : []));
    if (rows.length) lines.push(`| ${columns.map(t).join(' | ')} |\n| ${columns.map(() => '---').join(' | ')} |\n${rows.join('\n')}`);
    else lines.push(t('noVerifiedExperiments'));
    lines.push(...sourceList);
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
    const summary = codes.has('method_title_match') ? methodLinks(answer.summary) : answer.summary;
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

export function assistantAnswerMarkdown(answer, options) {
  const body = answerMarkdown(answer, options);
  const filters = appliedQueryText(answer.appliedQuery, { t: options.t, literal });
  return filters ? filters + '\n\n' + body : body;
}
