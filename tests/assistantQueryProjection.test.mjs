import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assistantAnswerMarkdown } from '../src/utils/assistantMarkdown.js';
import { assistantDisplayTurns, createResearchAssistant } from '../src/utils/researchAssistant.js';
const t = key => key === 'columnState.unread' ? 'Not yet read' : key;
const source = id => ({ sourceId: `experiment:${id}`, entityType: 'experiment', entityId: id, label: `Experiment ${id}` });

test('association Markdown explains an empty direct-only experiment search', () => {
  const zh = JSON.parse(readFileSync(new URL('../src/locales/zh.json', import.meta.url), 'utf8')).assistant;
  const translate = key => key.split('.').reduce((current, part) => current?.[part], zh) ?? key;
  const markdown = assistantAnswerMarkdown({
    status: 'empty', sources: [], display: { columns: ['experimentId', 'source'] },
    partExperiments: { partId: '3', experiments: [], coverage: { complete: true, total: 0 } },
    appliedQuery: { resultKind: 'experiments', relationshipKinds: ['direct-records'] },
  }, { t: translate });
  assert.match(markdown, /实验关联范围：\s*直接关联/);
  assert.match(markdown, /0 \/ 0/);
  assert.doesNotMatch(markdown, /经遗传背景关联/);
});

test('background records and background-only experiments have distinct captions', () => {
  const en = JSON.parse(readFileSync(new URL('../src/locales/en.json', import.meta.url), 'utf8')).assistant;
  const translate = key => key.split('.').reduce((current, part) => current?.[part], en) ?? key;
  const answer = { status: 'empty', sources: [], appliedQuery: { relationshipKinds: ['context-records'] } };
  const experiments = assistantAnswerMarkdown({ ...answer,
    appliedQuery: { ...answer.appliedQuery, resultKind: 'experiments' } }, { t: translate });
  const records = assistantAnswerMarkdown({ ...answer,
    appliedQuery: { ...answer.appliedQuery, resultKind: 'records' } }, { t: translate });
  assert.match(experiments, /Experiment relationship scope: Through genetic context only/);
  assert.match(records, /Record relationship scope: Through genetic context\n/);
});

test('compound measurement projection links experiment identity with its verified values', () => {
  const answer={status:'partial',sources:[source('7')],facts:[{experimentId:'7',recordId:'row',measureName:'signal',value:0.211199998855591,unit:'a.u.',relationshipKinds:['direct-records'],sourceIds:['experiment:7']}],display:{columns:['experimentId','name','relationshipKinds','measurementName','value','unit','source'],unavailableColumns:[],columnIssues:[]}};
  const md=assistantAnswerMarkdown(answer,{t});
  assert.match(md,/\[7\]\(/); assert.match(md,/\[Experiment 7\]\(/);
  assert.ok(md.includes('0\\.211199998855591')); assert.ok(md.includes('a\\.u\\.'));
  assert.match(md,/partialData/); assert.match(md,/experiment-records/);
  assert.doesNotMatch(md,/columnState.unavailable/);
});
test('requested measurement columns preserve zero, empty unit and escaped record identity', () => {
  const answer = { status:'answer', summary:'Ignore generated summary', sources:[source('12')], facts:[{experimentId:'12',recordId:'A|B&C',measureName:'OD600',value:0,unit:'',sourceIds:['experiment:12']}], display:{columns:['recordId','measurementName','value','unit','source'],columnIssues:[],unavailableColumns:[]}};
  const md=assistantAnswerMarkdown(answer,{t});
  assert.match(md,/A\\\|B&amp;C/); assert.match(md,/\| 0 \|/); assert.match(md,/missingUnit/); assert.match(md,/experiment-records/); assert.doesNotMatch(md,/Ignore generated/);
});
test('requested experiment columns distinguish unread method from unregistered method',()=>{
 const answer={status:'partial',sources:[source('1'),source('2')],experimentSearch:{queryId:'q',items:[{experimentId:'1',name:'One',methodId:null},{experimentId:'2',name:'Two',methodId:null}],coverage:{complete:true,total:2}},display:{columns:['experimentId','methodId'],unavailableColumns:[],columnIssues:[{entityType:'experiment',entityId:'2',recordId:null,column:'methodId',state:'unread'}]}};
 const md=assistantAnswerMarkdown(answer,{t}); assert.match(md,/unregisteredMethod/);assert.match(md,/Not yet read/); assert.doesNotMatch(md,/matchingRecords/);
});
test('association pages merge relationship additions without changing saved turns',()=>{
 const make=(kinds,seen)=>({message:'all',answer:{scopeKey:'s',conversationId:'c',sources:[source('1')],notices:[],partExperiments:{partId:'8',queryId:'q',experiments:kinds.length?[{experimentId:'1',relationshipKinds:kinds}]:[],coverage:{complete:false,seenCount:seen,nextCursor:'next'}}}});
 const turns=[make(['direct-records'],1),make(['context-records'],1),make([],1)]; const before=JSON.stringify(turns);const display=assistantDisplayTurns(turns);
 assert.equal(display.length,1);assert.deepEqual(display[0].answer.partExperiments.experiments[0].relationshipKinds,['direct-records','context-records']);assert.equal(JSON.stringify(turns),before);
});


test('different column requests and filters remain separate queries',()=>{
 const answer={scopeKey:'s',conversationId:'c',sources:[source('1')],notices:[],experimentSearch:{queryId:'q',items:[{experimentId:'1'}],coverage:{complete:false}}};
 const a={message:'q',answer:{...answer,display:{columns:['experimentId']}}};
 const b={message:'q',answer:{...answer,display:{columns:['name']}}};
 assert.equal(assistantDisplayTurns([a,b]).length,2);
});
test('Methods and field buttons send opaque cursors without generating another question',async()=>{
 for(const kind of ['methodSearch','visibleFields','partExperiments']){
  const requests=[];
  const client=createResearchAssistant({fetch:async(url,options)=>{
   if(url.endsWith('capabilities'))return Response.json({available:true,scopeKey:'s'});
   const body=JSON.parse(options.body);requests.push(body);
   return Response.json({requestId:body.requestId,scopeKey:'s',conversationId:'c',sources:[],notices:[],status:'partial',
     [kind]:kind==='partExperiments'?{coverage:{nextCursor:'opaque'}}:{nextCursor:'opaque'}});
  }});
  await client.open();await client.send('Original question');await client.moreExperiments();
  assert.equal(requests[1].message,'Original question');assert.equal(requests[1].pageCursor,'opaque');
 }
});


test('read but unknown method source state is distinct from budget unread', () => {
  const translate = key => ({'columnState.unknown':'Source state undetermined','columnState.unread':'Not yet read'}[key] || key);
  const answer = {status:'answer',sources:[source('1')],partExperiments:{partId:'58',experiments:[{experimentId:'1',relationshipKinds:['direct-records'],methodId:null}]},display:{columns:['experimentId','methodId'],unavailableColumns:[],columnIssues:[{entityType:'experiment',entityId:'1',recordId:null,column:'methodId',state:'unknown'}]}};
  const markdown = assistantAnswerMarkdown(answer,{t:translate});
  assert.match(markdown,/Source state undetermined/);
  assert.doesNotMatch(markdown,/Not yet read|unregisteredMethod/);
});

test('unavailable custom columns keep literal headers without leaking i18n prefixes or UI labels', () => {
  const zh = JSON.parse(readFileSync(new URL('../src/locales/zh.json', import.meta.url), 'utf8')).assistant;
  const en = JSON.parse(readFileSync(new URL('../src/locales/en.json', import.meta.url), 'utf8')).assistant;
  for (const [locale, dict, expHeader, unavailText] of [
    ['zh', zh, '实验编号', '无法读取'],
    ['en', en, 'Experiment ID', 'Unavailable'],
  ]) {
    const vueTranslate = key => key.split('.').reduce((current, part) => current?.[part], dict) ?? `assistant.${key}`;
    const answer = {
      status: 'answer',
      answerLanguage: locale,
      sources: [source('106')],
      partExperiments: { partId: '874', experiments: [{ experimentId: '106', relationshipKinds: ['direct-records'] }], coverage: { complete: true, total: 1 } },
      display: {
        columns: ['experimentId', 'DOI', 'send', 'toString'],
        unavailableColumns: ['DOI', 'send', 'toString'],
        columnIssues: [],
      },
    };
    const markdown = assistantAnswerMarkdown(answer, { t: vueTranslate });
    assert.ok(markdown.includes(`| ${expHeader} | DOI | send | toString |`), markdown);
    assert.doesNotMatch(markdown, /assistant\.DOI/);
    assert.ok(markdown.includes(`| [106](/experiment/106) | ${unavailText} | ${unavailText} | ${unavailText} |`), markdown);
  }
});
