import assert from 'node:assert/strict';
import {test} from 'node:test';
import {prepareTargetedPartExport, validateTargetedPartExport} from '../src/utils/gpcsTargetedPartExport.js';
import {buildExportFiles} from '../src/utils/gpcsExportFiles.js';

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
