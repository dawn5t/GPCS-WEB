import test from 'node:test';
import assert from 'node:assert/strict';
import { assistantAnswerMarkdown } from '../src/utils/assistantMarkdown.js';

const labels = { 'status.partial': '部分结果', measurement: '测量', experiment: '实验', record: '记录', sample: '样本', value: '数值', unit: '单位', unknown: '未知', missing: '未记录', missingUnit: '未记录单位', sources: '来源', globalEnvironment: '整体条件', recordEnvironment: '记录条件', incomplete: '尚未完整读取', 'coverage.direct': '直接关联', distribution: '分布' };
const t = key => labels[key] || key;
const answer = {
  status: 'partial', summary: '**有效测量**\n\n- 保留零值。', notices: [{ code: 'partial', text: '尚有未读取的记录。' }],
  sources: [{ sourceId: 'experiment:7', entityType: 'experiment', entityId: '7', label: '实验 [原始]' }],
  experimentDetails: [{ experimentId: '7', name: '实验 [原始]', globalEnvironment: [{ name: 'temperature', value: 0, unit: 'C' }] }],
  facts: [{ experimentId: '7', recordId: 'r|zero', sampleId: 'A', contextId: null, partIds: [12], measureName: '<img src=x>', value: 0, unit: 'AU', recordEnvironment: [], relationshipKinds: ['direct-records'], sourceIds: ['experiment:7'] }, { experimentId: '7', recordId: 'unknown', sampleId: null, partIds: [], measureName: 'signal', value: null, unit: null, recordEnvironment: null, relationshipKinds: [], sourceIds: ['experiment:7'] }],
  coverage: { direct: { loaded: 2, total: null, hasMore: true, indexPartial: false }, context: null, records: null },
};

test('answer Markdown includes the original summary, complete evidence, coverage and navigable sources', () => {
  const text = assistantAnswerMarkdown(answer, { t, sourceUrl: () => 'http://localhost/experiment/7' });
  assert.ok(text.includes('**有效测量**'));
  assert.ok(text.includes('| 0 | AU |'));
  assert.ok(text.includes('| 未知 | 未记录单位 |'));
  assert.ok(text.includes('temperature: 0 C'));
  assert.ok(text.includes('2 / 未知'));
  assert.ok(text.includes('尚有未读取的记录。'));
  assert.ok(text.includes('(http://localhost/experiment/7)'));
  assert.ok(text.includes('r\\|zero'));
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

test('each measurement preserves its source IDs and entity-shaped data remains literal Markdown text', () => {
  const value = structuredClone(answer);
  value.facts[0].sampleId = 'A &copy;'; value.facts[0].unit = '&mu;';
  const text = assistantAnswerMarkdown(value, { t });
  const row = text.split('\n').find(line => line.includes('r\\|zero'));
  assert.ok(row.includes('experiment:7'));
  assert.ok(row.includes('A &amp;copy;'));
  assert.ok(row.includes('&amp;mu;'));
});
