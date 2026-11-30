import test from 'node:test';
import assert from 'node:assert/strict';
import { assistantAnswerMarkdown } from '../src/utils/assistantMarkdown.js';

const labels = { 'status.partial': '部分结果', measurement: '测量', experiment: '实验', record: '记录', sample: '样本', value: '数值', unit: '单位', unknown: '未知', missing: '未记录', missingUnit: '未记录单位', sources: '来源', globalEnvironment: '整体条件', recordEnvironment: '记录条件', incomplete: '尚未完整读取', 'coverage.direct': '直接关联', distribution: '分布', invalidAnswer: '回答来源无法核对，请重新查询。', partialAssociations: '实验列表可能不完整。', partialData: '数据可能不完整。' };
const t = key => labels[key] || key;

test('registered method replies use verified identities, preserve names and omit unrequested steps', () => {
  const result = { status: 'answer', responseStyle: 'brief', answerLanguage: 'en', summary: 'Unrequested steps', notices: [],
    experimentMethod: { experimentId: '28', methodId: '9', methodName: 'Method [原文]', registrationState: 'verified' },
    sources: [{ sourceId: 'experiment:28', entityType: 'experiment', entityId: '28', label: 'Experiment' },
      { sourceId: 'method:9', entityType: 'method', entityId: '9', label: 'Method [原文]' }] };
  const text = assistantAnswerMarkdown(result, { t, sourceUrl: source => `/${source.entityType}/${source.entityId}?context=now` });
  assert.ok(text.includes('(/experiment/28?context=now)'));
  assert.ok(text.includes('[Method \\[原文\\]](/method/9?context=now)'));
  assert.ok(!text.includes('Unrequested steps'));
  result.sources.pop();
  assert.equal(assistantAnswerMarkdown(result, { t }), t('invalidAnswer'));
  result.experimentMethod.registrationState = 'unavailable';
  assert.ok(!assistantAnswerMarkdown(result, { t }).includes('/method/9'));
  result.experimentMethod.registrationState = 'unregistered'; result.experimentMethod.methodId = null;
  assert.ok(assistantAnswerMarkdown(result, { t }).includes('unregisteredMethod'));
});

test('method registration distinguishes missing, null and empty source fields without inventing a method link', () => {
  const states = { missing: 'Field missing', null: 'Unknown null', empty: 'Empty string' };
  const translate = key => states[key.replace('columnState.', '')] || t(key);
  for (const state of ['missing', 'null', 'empty']) {
    const answer = { status: 'answer', experimentMethod: { experimentId: '79', methodId: null, methodName: null, registrationState: 'unregistered' },
      display: { columns: ['methodId'], columnIssues: [{ entityType: 'experiment', entityId: '79', recordId: null, column: 'methodId', state }] },
      sources: [{ sourceId: 'experiment:79', entityType: 'experiment', entityId: '79', label: 'Experiment 79' }] };
    const markdown = assistantAnswerMarkdown(answer, { t: translate });
    assert.ok(markdown.includes(states[state]), state);
    assert.ok(markdown.includes('unregisteredMethod'));
    assert.ok(markdown.includes('/experiment/79'));
    assert.ok(!markdown.includes('/method/'));
    answer.display.columnIssues[0].entityId = '113';
    assert.ok(!assistantAnswerMarkdown(answer, { t: translate }).includes(states[state]), 'Another experiment cannot supply this field state');
  }
});

test('legacy method zero remains unregistered while its explicit source-value notice is copied', () => {
  const answer = { experimentMethod: { experimentId: '79', methodId: null, methodName: null, registrationState: 'unregistered' },
    sources: [{ sourceId: 'experiment:79', entityType: 'experiment', entityId: '79', label: 'Experiment 79' }],
    notices: [{ code: 'method_zero_sentinel', text: 'The original method ID is 0; GPCS uses 0 for no registered method.' }] };
  const markdown = assistantAnswerMarkdown(answer, { t });
  assert.ok(markdown.includes('unregisteredMethod'));
  assert.ok(markdown.includes('The original method ID is 0'));
  assert.ok(markdown.includes('/experiment/79'));
  assert.ok(!markdown.includes('/method/0'));
});

test('IDs and names preference keeps a two-column linked table and partial coverage', () => {
  const result = { status: 'partial', answerLanguage: 'en', responseStyle: 'ids_names', summary: '',
    partExperiments: { partId: '17', experiments: [{ experimentId: '28', relationshipKinds: ['direct-records'] }] },
    sources: [{ sourceId: 'part:17', entityType: 'part', entityId: '17', label: 'Part A' },
      { sourceId: 'experiment:28', entityType: 'experiment', entityId: '28', label: 'E | zero' }],
    notices: [], coverage: { direct: { hasMore: true } } };
  const text = assistantAnswerMarkdown(result, { t });
  assert.ok(text.includes('| experimentNumber | experimentName |\n| --- | --- |'));
  assert.ok(text.includes('[28](/experiment/28)'));
  assert.ok(text.includes('[E \\| zero](/experiment/28)'));
  assert.ok(text.includes(t('partialAssociations')));
  assert.ok(!text.includes('measurementData'));
});

test('experiment discovery copies verified links and matching conditions without losing zero or unknown values', () => {
  const result = {
    status: 'partial', summary: '两个实验登记了同一方法。\n- [培养方法](/method/3)', notices: [],
    sources: [
      { sourceId: 'experiment:7', entityType: 'experiment', entityId: '7', label: '培养实验' },
      { sourceId: 'context:4', entityType: 'context', entityId: '4', label: '酵母背景' },
      { sourceId: 'method:3', entityType: 'method', entityId: '3', label: '培养方法' },
    ],
    experimentSearch: { items: [{ experimentId: '7', name: '培养实验', methodId: '3', contextIds: ['4'], recordIds: ['r|1'],
      conditions: [{ name: 'host', value: 'Saccharomyces cerevisiae', unit: '', scope: 'context', recordId: 'r|1' },
        { name: 'temperature', value: 0, unit: 'C', scope: 'effective', recordId: 'r|1' },
        { name: 'note', value: null, unit: null, scope: 'record', recordId: 'r|1' }] }],
      coverage: { complete: false, total: null, verified: 1, hasMore: true, nextCursor: null } },
  };
  const text = assistantAnswerMarkdown(result, { t, sourceUrl: (source, section) => `/${source.entityType}/${source.entityId}?context=current${section === 'records' ? '#experiment-records' : ''}` });
  for (const url of ['/experiment/7?context=current', '/context/4?context=current', '/method/3?context=current', '/experiment/7?context=current#experiment-records']) assert.ok(text.includes(url));
  assert.ok(text.includes('Saccharomyces cerevisiae'));
  assert.ok(!text.includes('Saccharomyces cerevisiae 未记录单位'));
  assert.ok(text.includes('temperature: 0 C'));
  assert.ok(text.includes('note: 未知'));
  assert.ok(text.includes('r\\|1'));
  assert.ok(text.includes('数据可能不完整。'));
  assert.equal((text.match(/两个实验登记了同一方法。/g) || []).length, 1);
  assert.ok(!text.includes('](/method/3)'));
  for (const id of ['r2', 'r3', 'r4']) {
    result.experimentSearch.items[0].recordIds.push(id);
    result.experimentSearch.items[0].conditions.push({ name: 'host', value: 'Saccharomyces cerevisiae', unit: '', scope: 'context', recordId: id });
  }
  const compact = assistantAnswerMarkdown(result, { t });
  assert.equal((compact.match(/Saccharomyces cerevisiae/g) || []).length, 1);
  assert.ok(compact.includes('moreMatchingRecords: 1'));
  result.sources = result.sources.filter(source => source.entityType !== 'method');
  assert.ok(!assistantAnswerMarkdown(result, { t }).includes('](/method/3)'));
  result.sources = [];
  assert.equal(assistantAnswerMarkdown(result, { t }), t('invalidAnswer'));
});
const answer = {
  status: 'partial', summary: '**有效测量**\n\n- 保留零值。', notices: [{ code: 'partial', text: '尚有未读取的记录。' }],
  sources: [{ sourceId: 'experiment:7', entityType: 'experiment', entityId: '7', label: '实验 [原始]' }],
  experimentDetails: [{ experimentId: '7', name: '实验 [原始]', globalEnvironment: [{ name: 'temperature', value: 0, unit: 'C' }] }],
  facts: [{ experimentId: '7', recordId: 'r|zero', sampleId: 'A', contextId: null, partIds: [12], measureName: '<img src=x>', value: 0, unit: 'AU', recordEnvironment: [], relationshipKinds: ['direct-records'], sourceIds: ['experiment:7'] }, { experimentId: '7', recordId: 'unknown', sampleId: null, partIds: [], measureName: 'signal', value: null, unit: null, recordEnvironment: null, relationshipKinds: [], sourceIds: ['experiment:7'] }],
  coverage: { direct: { loaded: 2, total: null, hasMore: true, indexPartial: false }, context: null, records: null },
};

test('registered method steps preserve tables and both experiment and method source links when copied', () => {
  const summary = '## 酵母方法\n\n### 1. 记录\n\n| 读数 |\n| --- |\n| 0 |\n\n第二段。';
  const sources = [
    { sourceId: 'experiment:1', entityType: 'experiment', entityId: '1', label: '登记实验' },
    { sourceId: 'method:3', entityType: 'method', entityId: '3', label: '酵母方法' },
  ];
  const text = assistantAnswerMarkdown({ status: 'answer', summary, sources, notices: [], facts: [] }, {
    t, sourceUrl: source => `/${source.entityType}/${source.entityId}?context=current`,
  });
  assert.ok(text.includes(summary));
  assert.ok(text.includes('(/method/3?context=current)'));
  assert.ok(text.includes('(/experiment/1?context=current)'));
});

test('paged experiment methods are grouped from all displayed pages with verified source links', () => {
  const result = { status: 'answer', summary: 'Last page summary', notices: [],
    sources: [
      ...['1', '2'].map(id => ({ sourceId: `experiment:${id}`, entityType: 'experiment', entityId: id, label: `E${id}` })),
      { sourceId: 'method:3', entityType: 'method', entityId: '3', label: 'Shared method' },
    ],
    experimentSearch: { queryId: 'initial', methodsRequested: true, items: ['1', '2'].map(id => ({ experimentId: id, name: `E${id}`, methodId: '3', contextIds: [], recordIds: [], conditions: [] })),
      coverage: { complete: true, total: 2, verified: 2, hasMore: false, nextCursor: null } },
  };
  const text = assistantAnswerMarkdown(result, { t });
  assert.ok(text.includes('shownExperiments: 2 / 2'));
  assert.equal((text.match(/Shared method/g) || []).length, 1);
  assert.ok(text.includes('[1](/experiment/1)、[2](/experiment/2)'));
  assert.ok(!text.includes('Last page summary'));
});

test('method title result links and copied sources use the current access context', () => {
  const text = assistantAnswerMarkdown({ status: 'answer', summary: '## 方法标题匹配\n\n- [酵母方法](/method/3)（编号 3）',
    notices: [{ code: 'method_title_match', text: '按标题匹配。' }],
    sources: [{ sourceId: 'method:3', entityType: 'method', entityId: '3', label: '酵母方法' }],
  }, { t, sourceUrl: source => `/method/${source.entityId}?context=current` });
  assert.equal((text.match(/\/method\/3\?context=current/g) || []).length, 2);
  assert.ok(!text.includes('](/method/3)'));
});

test('part experiment answers show two sections with verified navigable entries', () => {
  const result = structuredClone(answer);
  result.summary = '- 当前列出已核实的关联。';
  result.sources.unshift({ sourceId: 'part:12', entityType: 'part', entityId: '12', label: 'Fixture part' });
  result.partExperiments = {
    partId: '12', experiments: [{ experimentId: '7', relationshipKinds: ['direct-records'] }],
  };
  const text = assistantAnswerMarkdown(result, {
    t,
    sourceUrl: (source, section) => `http://localhost/${source.entityType}/${source.entityId}${section === 'records' ? '#experiment-records' : ''}`,
  });
  assert.equal((text.match(/^## /gm) || []).length, 2);
  assert.ok(text.includes('http://localhost/experiment/7#experiment-records'));
  assert.ok(text.includes('实验 \\[原始\\]'));
  assert.ok(!text.includes('temperature: 0 C'));
  assert.ok(!text.includes('r\\|zero'));
});

test('legacy summaries retain their words and navigable sources without appended evidence or coverage sections', () => {
  const text = assistantAnswerMarkdown(answer, { t, sourceUrl: () => 'http://localhost/experiment/7' });
  assert.ok(text.includes('**有效测量**'));
  assert.ok(!text.includes('| 0 | AU |'));
  assert.ok(!text.includes('temperature: 0 C'));
  assert.ok(!text.includes('2 / 未知'));
  assert.ok(text.includes('尚有未读取的记录。'));
  assert.ok(text.includes('(http://localhost/experiment/7)'));
  assert.ok(!text.includes('r\\|zero'));
  assert.ok(!text.includes('<img src=x>'));
});

test('copy writes the original Markdown and reports clipboard rejection when no fallback is available', async () => {
  const { copyAssistantMarkdown } = await import('../src/utils/assistantMarkdown.js');
  const written = [];
  const raw = '**结果**\n\n| 数值 |\n| --- |\n| 0 |';
  assert.equal(await copyAssistantMarkdown(raw, { clipboard: { writeText: async text => written.push(text) }, document: null }), true);
  assert.deepEqual(written, [raw]);
  assert.equal(await copyAssistantMarkdown(raw, { clipboard: { writeText: async () => { throw new Error('denied'); } }, document: null }), false);
});

test('measurement fallback preserves zero, unknowns, original units and literal fields with links to the right experiment', () => {
  const value = structuredClone(answer);
  value.summary = null;
  value.presentation = 'measurements';
  value.facts[0].sampleId = 'A &copy;'; value.facts[0].unit = '&mu;';
  const text = assistantAnswerMarkdown(value, { t });
  const row = text.split('\n').find(line => line.includes('r\\|zero'));
  assert.ok(row.includes('](/experiment/7)'));
  assert.ok(row.includes('| 0 |'));
  assert.ok(row.includes('A &amp;copy;'));
  assert.ok(row.includes('&amp;mu;'));
  assert.ok(text.includes('| 未知 | 未知 |'));
});

test('part overview uses the verified source, literal text and zero strength', () => {
  const overview = {
    status: 'answer',
    partOverview: { partId: '1211', functionality: 'CDS', sequenceLength: 795, noteExcerpt: 'literal <img src=x> &copy;',
                    strength: { selectionOutcome: 'display-default', value: 0, unit: 'RPU' } },
    sources: [{ sourceId: 'part:1211', entityType: 'part', entityId: '1211', label: 'msGFP [Myc]' }],
    notices: [{ code: 'history_not_saved', text: '本轮回答未保存。' }],
  };
  const text = assistantAnswerMarkdown(overview, { t });
  assert.ok(text.includes('msGFP \\[Myc\\]'));
  assert.ok(text.includes('[1211](/part/1211)'));
  assert.ok(text.includes('CDS'));
  assert.ok(text.includes('795 bp'));
  assert.ok(text.includes('0 RPU'));
  assert.ok(text.includes('\\<img src=x\\> &amp;copy;'));
  assert.ok(text.includes('本轮回答未保存。'));
  overview.partOverview.strength.selectionOutcome = 'first-valid-default';
  assert.ok(assistantAnswerMarkdown(overview, { t }).includes('0 RPU（overviewStrengthOutcome.first-valid-default）'));
  overview.partOverview.strength = { selectionOutcome: 'no-valid-measurements', value: null, unit: null };
  assert.ok(assistantAnswerMarkdown(overview, { t }).includes('overviewStrengthOutcome.no-valid-measurements'));
  overview.sources[0].sourceId = 'part:32';
  assert.equal(assistantAnswerMarkdown(overview, { t }), t('invalidAnswer'));
});

test('greeting replies have no mechanical status heading', () => {
  const text = assistantAnswerMarkdown({ status: 'answer', summary: '你好！我可以帮你检索 GPCS。', sources: [], facts: [], notices: [] }, { t });
  assert.equal(text, '你好！我可以帮你检索 GPCS。');
});

test('old answers with a missing summary do not infer a measurement view from stored facts', () => {
  const legacy = structuredClone(answer);
  legacy.summary = null;
  const text = assistantAnswerMarkdown(legacy, { t });
  assert.ok(!text.includes('| 0 |'));
  assert.ok(!text.includes('r\\|zero'));
  assert.ok(text.includes('/experiment/7'));
});

test('brief tables keep the unsaved-history warning and reject entries without matching sources', () => {
  const result = structuredClone(answer);
  result.sources.unshift({ sourceId: 'part:12', entityType: 'part', entityId: '12', label: 'Fixture part' });
  result.partExperiments = { partId: '12', experiments: [{ experimentId: '7', relationshipKinds: ['context-records'] }] };
  result.notices.push({ code: 'history_not_saved', text: '本次回答未保存到历史。' }, { code: 'snapshot_limit', text: '重复的过程提示' });
  const text = assistantAnswerMarkdown(result, { t });
  assert.ok(text.includes('本次回答未保存到历史。'));
  assert.ok(text.includes('实验列表可能不完整。'));
  assert.ok(!text.includes('重复的过程提示'));
  result.partExperiments.experiments[0].experimentId = '999';
  assert.equal(assistantAnswerMarkdown(result, { t }), '回答来源无法核对，请重新查询。');
});
