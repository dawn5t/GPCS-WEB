import assert from 'node:assert/strict';
import {test} from 'node:test';
import JSZip from 'jszip';
import {prepareTargetedPartExport, validateTargetedPartExport} from '../src/utils/gpcsTargetedPartExport.js';
import {buildExportFiles, createExportArchive} from '../src/utils/gpcsExportFiles.js';

const dataVersion = {dataset: 'dataset-a', indexVersion: 'generation-one', strengthPreferencesVersion: 'unconfigured'};
function response() {
    const matches = [{rootPartID: 3, kind: 'direct', contextID: null}];
    return {
        scope: {rootPartIDs: [3], relationMode: 'direct'},
        dataVersion,
        startedAt: '2026-11-23T00:00:00Z', finishedAt: '2026-11-23T00:00:01Z',
        expected: {parts: [3], sequences: [3], experiments: [8], contexts: [2], methods: [19]},
        parts: [{ID: 3, sequence: 'ACGT'}],
        experiments: [{ID: 8, name: 'fixture', methodID: 19, records: [
            {ID: '', value: 0, unit: '', name: 'measure', contextID: 2, sampleID: 'sample', partIDs: [3]},
        ]}],
        contexts: [{ID: 2, name: 'context'}], methods: [],
        recordScope: [
            {experimentID: 8, recordID: '', sourcePosition: 6, recordIndex: 7, matches},
            {experimentID: 8, recordID: 'missing', sourcePosition: 8, recordIndex: null, matches},
        ],
        issues: [{entityType: 'method', ID: 19, code: 'missing'}],
        relationshipCoverage: {status: 'COMPLETE', issues: []},
        expandedAdditions: {records: 0, experiments: 0, contexts: 0, methods: 0},
    };
}

test('targeted preview and archive use one manifest and original experiment positions', async () => {
    const specimen = response();
    specimen.recordScope[0].recordID = null;
    const selection = await prepareTargetedPartExport({
        client: {post: async () => ({data: specimen})}, rootPartIDs: ['3', 3], relationMode: 'direct',
    });
    assert.equal(selection.manifest.schemaVersion, 6);
    assert.equal(selection.manifest.scope.dataStatus, 'INCOMPLETE');
    assert.equal(selection.manifest.relationshipCoverage.status, 'COMPLETE');
    assert.equal(selection.manifest.scope.expectedCounts.records, 2);
    assert.equal(selection.counts.records, 1);
    assert.equal(selection.snapshot.records[0].recordIndex, 7);
    assert.equal(selection.snapshot.records[0].value, 0);
    const archive = buildExportFiles(selection.snapshot, {
        scope: selection.scope, preparedManifest: selection.manifest,
    });
    assert.deepEqual(JSON.parse(archive.files.get('manifest.json')), selection.manifest);
    assert.equal(archive.manifest.status, 'INCOMPLETE');
});

test('a stale version or a mismatched returned root does not provide a usable preview', async () => {
    await assert.rejects(validateTargetedPartExport({
        client: {get: async () => ({data: {...dataVersion, indexVersion: 'next'}})},
        dataVersion,
    }), {code: 'selection_source_changed'});
    await assert.rejects(prepareTargetedPartExport({
        client: {post: async () => ({data: response()})},
        rootPartIDs: [7], relationMode: 'direct',
    }), {code: 'invalid_selection_response'});
});

function batchFixture(change = (_, data) => data) {
    const full = response();
    full.scope = {rootPartIDs: [3, 10], relationMode: 'context-expanded'};
    full.parts.push({ID: 10, sequence: 'GG'});
    full.expected.parts = full.expected.sequences = [3, 10];
    full.expected.experiments.push(21);
    full.expected.contexts.push(4);
    Object.assign(full.recordScope[0], {recordID: null, contextID: 2, methodID: 19,
        matches: [{rootPartID: 10, kind: 'direct', contextID: null}, {rootPartID: 3, kind: 'direct', contextID: null}]});
    Object.assign(full.recordScope[1], {contextID: 2, methodID: 19, recordIndex: 9});
    full.experiments[0].records[0].partIDs = [3, 10];
    full.experiments[0].records.push({ID: 'missing', value: 1, contextID: 2, partIDs: [3]});
    full.recordScope.push({experimentID: 21, recordID: 'added', sourcePosition: 0, recordIndex: 1,
        contextID: 4, methodID: 19, matches: [{rootPartID: 3, kind: 'context', contextID: 4}]});
    full.experiments.push({ID: 21, methodID: 19, records: [{ID: 'added', value: 2, contextID: 4, partIDs: [5]}]});
    full.contexts.push({ID: 4, name: 'added context'});
    full.expandedAdditions = {records: 1, experiments: 1, contexts: 0, methods: 0};
    const plan = {kind: 'batch-plan', scope: full.scope, dataVersion,
        startedAt: full.startedAt, expected: full.expected, relationshipCoverage: full.relationshipCoverage,
        directExpected: {experiments: [8], contexts: [2, 4], methods: [19]},
        experimentEvidence: [
            {ID: 8, sourceRecords: 9, records: [
                [6, null, 2, 19, [[3, 'direct', null], [10, 'direct', null]]],
                [8, 'missing', 2, 19, [[3, 'direct', null]]],
            ]},
            {ID: 21, sourceRecords: 1, records: [[0, 'added', 4, 19, [[3, 'context', 4]]]]},
        ],
    };
    const transport = data => ({data, headers: {'x-gpcs-selection-bytes': String(Buffer.byteLength(JSON.stringify(data)))}});
    const calls = [];
    const client = {
        post: async (path, body, options) => {
            assert.equal(path, '/api/export/part-selection/prepare');
            assert.equal(options.headers['X-GPCS-Selection-Batches'], '1');
            calls.push(body.batch ?? 'plan');
            if (!body.batch) return transport(structuredClone(plan));
            const {entity, ids} = body.batch;
            assert.deepEqual(body.batch.dataVersion, dataVersion);
            const result = {kind: 'batch', scope: full.scope, dataVersion, batch: {entity, ids},
                finishedAt: full.finishedAt, parts: [], experiments: [], contexts: [], methods: [],
                recordScope: entity === 'experiments' ? full.recordScope.filter(row => ids.includes(row.experimentID)) : [],
                issues: entity === 'methods' ? full.issues : [], coverageIssues: []};
            result[entity] = full[entity].filter(item => ids.includes(item.ID));
            return transport(change(body.batch, structuredClone(result)));
        },
        get: async (path) => {
            assert.equal(path, '/api/export/part-selection/version');
            calls.push('version');
            return {data: dataVersion};
        },
    };
    return {client, calls, full, options: {client, relationMode: full.scope.relationMode, rootPartIDs: [10, 3, 10]}};
}

function overBudget() {
    return Object.assign(new Error('over budget'), {
        response: {status: 413, data: {detail: {code: 'selection_response_too_large'}}},
    });
}

test('a negotiated, split selection and a single response produce the same ZIP', async () => {
    const {options, calls, full} = batchFixture((request, data) => {
        if (request.entity === 'experiments' && request.ids.length > 1) throw overBudget();
        return data;
    });
    const progress = [];
    const selection = await prepareTargetedPartExport({...options, onProgress: value => progress.push(value)});
    assert.deepEqual(calls.filter(call => call.entity === 'experiments').map(call => call.ids), [[8, 21], [8], [21]]);
    assert.equal(calls.at(-1), 'version');
    assert.deepEqual(progress.map(event => event.completed), [0, 2, 3, 4, 6, 7]);
    const single = await prepareTargetedPartExport({ ...options, client: {post: async () => ({data: full})} });
    assert.deepEqual(selection.manifest, single.manifest);
    assert.deepEqual(selection.expandedAdditions, single.expandedAdditions);
    const archive = await createExportArchive(selection.snapshot, {
        scope: selection.scope, preparedManifest: selection.manifest, outputType: 'uint8array',
    });
    const zip = await JSZip.loadAsync(archive.data);
    assert.equal(JSON.parse(await zip.file('manifest.json').async('string')).scope.counts.records, 3);
    assert.equal(JSON.parse(await zip.file('experiments.json').async('string'))[1].records[0].ID, 'added');
    assert.match(await zip.file('sequences.fasta').async('string'), /part\|10\|/);
    assert.match(await zip.file('records.csv').async('string'), /added/);
});

test('batch responses cannot exchange same-count rows, evidence, or objects', async () => {
    const edits = [
        data => { data.recordScope[0].recordID = 'different'; data.experiments[0].records[0].ID = 'different'; },
        data => { data.recordScope[2].matches[0].contextID = 2; },
        data => { data.recordScope.push(data.recordScope[0]); },
        data => { data.recordScope.pop(); },
        data => { data.contexts.push({ID: 4}); },
        data => { data.experiments.pop(); },
        data => { data.batch.ids = [8]; },
        data => { data.scope.relationMode = 'direct'; },
        data => { data.issues.push({ID: 4, entityType: 'context', code: 'missing'}); },
        data => { data.experiments[0].records[0].contextID = 4; },
        data => { data.experiments[0].methodID = 21; },
        data => { data.experiments[0].records[0].partIDs = [10]; },
        data => { data.experiments[0].records.pop(); data.recordScope[1].recordIndex = null; },
        data => { data.issues = [{ID: 8, entityType: 'experiment', code: 'missing'}]; },
        data => {
            data.issues = data.coverageIssues = [{
                ID: 8, entityType: 'record', code: 'unverified_record', recordID: null, sourcePosition: 6,
            }];
        },
    ];
    for (const edit of edits) {
        const {options} = batchFixture((request, data) => {
            if (request.entity === 'experiments') edit(data);
            return data;
        });
        await assert.rejects(prepareTargetedPartExport(options), {code: 'invalid_selection_response'});
    }
    const {options} = batchFixture((request, data) => {
        if (request.entity === 'experiments') data.dataVersion.indexVersion = 'other';
        return data;
    });
    await assert.rejects(prepareTargetedPartExport(options), {code: 'selection_source_changed'});
});

test('a failed structure retains incomplete coverage after a later successful batch', async () => {
    const {options} = batchFixture((request, data) => {
        if (request.entity === 'contexts') {
            data.issues = data.coverageIssues = [{entityType: 'context', ID: 2, code: 'unverified_structure'}];
        }
        if (request.entity === 'experiments') {
            data.experiments.pop();
            data.recordScope[2].recordIndex = null;
            data.issues = [{entityType: 'experiment', ID: 21, code: 'unreadable'}];
        }
        return data;
    });
    const selection = await prepareTargetedPartExport(options);
    assert.equal(selection.manifest.relationshipCoverage.status, 'INCOMPLETE');
    assert.deepEqual(selection.manifest.relationshipCoverage.issues, [
        {entityType: 'context', ID: 2, code: 'unverified_structure'},
    ]);
    assert.equal(selection.manifest.scope.expectedCounts.records, 3);
    assert.equal(selection.manifest.scope.counts.records, 2);
    assert.equal(selection.manifest.recordScope.at(-1).recordID, 'added');
});

test('an oversized item, an exhausted response budget, and a revoked batch stop preparation', async () => {
    const oversized = batchFixture((request, result) => {
        if (request.entity === 'experiments') throw overBudget();
        return result;
    });
    await assert.rejects(prepareTargetedPartExport(oversized.options),
        {code: 'selection_batch_item_too_large', entity: 'experiments', ID: 8});
    assert(oversized.calls.every(call => call !== 'version'));

    const exhausted = batchFixture();
    const send = exhausted.client.post;
    exhausted.client.post = async (...args) => {
        const result = await send(...args);
        result.headers['x-gpcs-selection-bytes'] = String(32 * 1024 ** 2);
        return result;
    };
    await assert.rejects(prepareTargetedPartExport(exhausted.options), {code: 'selection_batch_total_exceeded'});
    const denied = Object.assign(new Error('denied'), {response: {status: 403, data: {detail: {code: 'selection_read_denied'}}}});
    const revoked = batchFixture(request => { throw denied; });
    await assert.rejects(prepareTargetedPartExport(revoked.options), error => error === denied);
    assert.equal(revoked.calls.length, 2);
});

test('the absolute preparation deadline is distinct from cancellation and request timeout', async t => {
    let now = 0;
    t.mock.method(performance, 'now', () => now);
    const transportError = Object.assign(new Error('request timeout'), {code: 'ECONNABORTED'});
    const slow = batchFixture(() => { now = 120001; throw transportError; });
    await assert.rejects(prepareTargetedPartExport(slow.options), {code: 'selection_batch_total_exceeded'});
    now = 0;
    const timeout = batchFixture(() => { throw transportError; });
    await assert.rejects(prepareTargetedPartExport(timeout.options), err => err === transportError);
    assert.equal(timeout.calls.length, 2);
    const controller = new AbortController();
    const cancelled = batchFixture((_, data) => { controller.abort(); return data; });
    await assert.rejects(prepareTargetedPartExport({...cancelled.options, signal: controller.signal}), {name: 'AbortError'});
    assert.equal(cancelled.calls.length, 2);
});

test('batch preparation supports signals without the native abort helper', async () => {
    const property = Object.getOwnPropertyDescriptor(AbortSignal.prototype, 'throwIfAborted');
    try {
        Object.defineProperty(AbortSignal.prototype, 'throwIfAborted', {value: undefined, configurable: true});
        const ready = batchFixture();
        const result = await prepareTargetedPartExport(ready.options);
        assert.equal(result.counts.records, 3);
        const controller = new AbortController();
        const cancelled = batchFixture((_, data) => { controller.abort(); return data; });
        await assert.rejects(prepareTargetedPartExport({...cancelled.options, signal: controller.signal}),
            {name: 'AbortError'});
    } finally {
        if (property) Object.defineProperty(AbortSignal.prototype, 'throwIfAborted', property);
        else delete AbortSignal.prototype.throwIfAborted;
    }
});
