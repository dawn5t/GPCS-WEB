// Requested columns are projected from verified facts, never generated summary text.
export function queryProjection(answer, { columns, t, literal, value, link, verifiedSource, sourceList }) {
  if (!columns?.length) return null;
  const association = answer.partExperiments;
  const search = answer.experimentSearch;
  const facts = answer.facts || [];
  if (!association && !search && !facts.length) return null;
  const items = association?.experiments ?? search?.items ?? facts;
  const measurements = !association && !search;
  const supported = measurements ? ['experimentId','name','relationshipKinds','recordId','measurementName','value','unit','source']
    : ['experimentId','name','methodId','source', ...(association ? ['relationshipKinds'] : ['matchingRecords','matchingConditions'])];
  const labels = {
    experimentId: 'experimentNumber',
    name: 'experimentName',
    relationshipKinds: 'relationshipTitle',
    methodId: 'registeredMethod',
    source: 'sources',
    recordId: 'record',
    measurementName: 'measurement',
    value: 'value',
    unit: 'unit',
    matchingRecords: 'matchingRecords',
    matchingConditions: 'matchingConditions',
  };
  const rows = [];
  for (const item of items) {
    const id = String(item.experimentId);
    const source = verifiedSource('experiment', id);
    if (!source || (measurements && !item.sourceIds?.includes(source.sourceId))) return t('invalidAnswer');
    const cells = columns.map(column => {
      const issue = answer.display.columnIssues?.find(entry => entry.entityType === 'experiment' && entry.entityId === id && (entry.recordId ?? null) === (measurements ? item.recordId : null) && entry.column === column);
      if (issue) return literal(t('columnState.' + issue.state));
      if (!supported.includes(column) || answer.display.unavailableColumns?.includes(column)) return literal(t('columnState.unavailable'));
      switch(column) {
        case 'experimentId': return link(source,id);
        case 'name': return link(source,item.name ?? source.label);
        case 'source': return link(source,t('sources'),measurements ? 'records' : undefined);
        case 'recordId': return literal(item.recordId);
        case 'measurementName': return value(item.measureName);
        case 'value': return value(item.value);
        case 'unit': return item.unit === '' ? literal(t('missingUnit')) : value(item.unit);
        case 'methodId': return item.methodId === undefined ? t('columnState.unread') : item.methodId === null ? t('unregisteredMethod') : link(verifiedSource('method',String(item.methodId)),item.methodId);
        case 'relationshipKinds': return literal((item.relationshipKinds || []).map(kind => t('briefRelationship.'+kind)).join(', '));
        case 'matchingRecords': return (item.recordIds || []).map(record => link(source,record,'records')).join('<br>') || t('missing');
        case 'matchingConditions': return (item.conditions || []).map(c => `${literal(c.name)}: ${value(c.value)}${c.unit ? ' '+literal(c.unit) : ''}`).join('<br>') || t('missing');
      }
    });
    rows.push(`| ${cells.join(' | ')} |`);
  }
  const lines = [`## ${t(measurements ? 'verifiedMeasurements' : 'matchedExperiments')}`];
  if (rows.length) lines.push(`| ${columns.map(c => literal(Object.hasOwn(labels, c) ? t(labels[c]) : c)).join(' | ')} |\n| ${columns.map(()=>'---').join(' | ')} |\n${rows.join('\n')}`);
  else lines.push(t('noVerifiedExperiments'));
  lines.push(...sourceList);
  const coverage = association?.coverage ?? search?.coverage;
  if (coverage) lines.push(`${t('shownExperiments')}: ${items.length}${coverage.total == null ? '' : ' / '+coverage.total}`);
  if (answer.status === 'partial' || coverage?.complete === false) lines.push(`> ${t('partialData')}`);
  for (const notice of answer.notices || []) lines.push(`> ${literal(notice.text)}`);
  return lines.join('\n\n');
}

export function appliedQueryText(query, { t, literal }) {
  if (!query) return '';
  const conditions = (query.hosts || []).map(host => `${t('host')}: ${literal(host.value)} (${t('queryMatch.'+host.match)})`);
  for (const c of query.conditions || []) conditions.push(`${literal(c.field)} ${t('queryOperator.'+c.op)} ${literal(c.value)}${c.unit ? ' '+literal(c.unit) : ''} (${t('conditionScope.'+c.scope)})`);
  const sections = [];
  if (conditions.length) {
    sections.push(`${t('appliedFilters')}: ${conditions.join('; ')}${query.sameRecord ? '. '+t('sameRecordRequired') : ''}`);
  }
  const relations = query.relationshipKinds || [];
  if (relations.length) {
    const records = query.resultKind === 'records';
    const label = records ? 'recordRelationshipScope' : 'experimentRelationshipScope';
    const backgroundOnly = !records && relations.length === 1 && relations[0] === 'context-records';
    const names = backgroundOnly
      ? t('backgroundOnlyRelationship')
      : relations.map(kind => t('briefRelationship.' + kind)).join(', ');
    sections.push(`${t(label)} ${literal(names)}`);
  }
  return sections.join('\n\n');
}
