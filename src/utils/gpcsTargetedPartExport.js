import {collectExternalReferences, flattenRecords} from './gpcsDataExport.js';
import {buildManifest} from './gpcsExportFiles.js';

const PART_EXPORT_PREPARE_PATH = '/api/export/part-selection/prepare';
const VERSION_PATH = '/api/export/part-selection/version';
const VERSION_FIELDS = ['dataset', 'indexVersion', 'strengthPreferencesVersion'];
const OBJECT_TYPES = ['parts', 'experiments', 'contexts', 'methods'];
const PREPARE_TIMEOUT_MS = 20000;

function failure(code) {
    return Object.assign(new Error(code), {code});
}

function ensure(condition) {
    if (!condition)
        throw failure('invalid_selection_response');
}

function validID(value) {
    return Number.isSafeInteger(value) && value > 0;
}

function equalIDs(left, right) {
    return Array.isArray(left) && left.length === right.length && left.every((id, i) => id === right[i]);
}

function validVersion(value) {
    return value && VERSION_FIELDS.every(field => typeof value[field] === 'string' && value[field] !== '');
}

function validateObjects(data, roots, relationMode) {
    ensure(data && equalIDs(data.scope?.rootPartIDs, roots) && data.scope.relationMode === relationMode);
    ensure(validVersion(data.dataVersion) && Array.isArray(data.recordScope) && Array.isArray(data.issues));
    ensure(data.relationshipCoverage?.status === 'COMPLETE' || data.relationshipCoverage?.status === 'INCOMPLETE');
    ensure(Array.isArray(data.relationshipCoverage.issues));
    for (const entity of OBJECT_TYPES) {
        const expected = data.expected?.[entity];
        const actual = data[entity];
        ensure(Array.isArray(expected) && expected.every(validID) && new Set(expected).size === expected.length);
        ensure(Array.isArray(actual));
        const ids = actual.map(item => item?.ID);
        const expectedIDs = new Set(expected);
        ensure(ids.every(id => expectedIDs.has(id)) && new Set(ids).size === ids.length);
    }
    ensure(equalIDs(data.expected.parts, roots) && equalIDs(data.expected.sequences, roots));
    ensure(equalIDs(data.parts.map(part => part.ID), roots));
}

function positionsForExperiments(data) {
    const rowsByExperiment = new Map();
    const identityKeys = new Set();
    const experimentIDs = new Set(data.expected.experiments);
    const roots = new Set(data.scope.rootPartIDs);
    const missingRecords = [];
    for (const row of data.recordScope) {
        ensure(row && experimentIDs.has(row.experimentID));
        ensure(row.recordID === null || (typeof row.recordID === 'string' && row.recordID !== ''));
        ensure(Number.isSafeInteger(row.sourcePosition) && row.sourcePosition >= 0);
        ensure(Array.isArray(row.matches) && row.matches.length > 0
            && row.matches.every(match => roots.has(match?.rootPartID) &&
                (match.kind === 'direct' || (data.scope.relationMode === 'context-expanded'
                    && match.kind === 'context' && validID(match.contextID)))));
        const identity = JSON.stringify([row.experimentID, row.recordID, row.recordID === null ? row.sourcePosition : null]);
        ensure(!identityKeys.has(identity));
        identityKeys.add(identity);
        if (row.recordIndex === null) {
            missingRecords.push({
                ID: row.experimentID, recordID: row.recordID, sourcePosition: row.sourcePosition,
                error: 'record_unavailable',
            });
            continue;
        }
        ensure(validID(row.recordIndex));
        if (!rowsByExperiment.has(row.experimentID))
            rowsByExperiment.set(row.experimentID, []);
        rowsByExperiment.get(row.experimentID).push(row);
    }
    const positions = new Map();
    for (const experiment of data.experiments) {
        const rows = (rowsByExperiment.get(experiment.ID) ?? []).sort((a, b) => a.recordIndex - b.recordIndex);
        ensure(Array.isArray(experiment.records) && experiment.records.length === rows.length);
        ensure(rows.every((row, index) => experiment.records[index]?.ID === (row.recordID ?? '')
            && (index === 0 || row.recordIndex > rows[index - 1].recordIndex)));
        positions.set(experiment.ID, rows.map(row => row.recordIndex));
        rowsByExperiment.delete(experiment.ID);
    }
    ensure(rowsByExperiment.size === 0);
    return {positions, missingRecords};
}

function projectSelection(data, source) {
    const {positions, missingRecords} = positionsForExperiments(data);
    const records = flattenRecords(data.experiments,
        new Map(data.contexts.map(context => [String(context.ID), context])), positions);
    const sequences = data.parts.filter(part => typeof part.sequence === 'string' &&
        part.sequence.replace(/\s+/g, '').length > 0).length;
    const counts = {parts: data.parts.length, sequences, records: records.length,
        experiments: data.experiments.length, contexts: data.contexts.length, methods: data.methods.length};
    const expectedCounts = Object.fromEntries(Object.entries(data.expected).map(([kind, ids]) => [kind, ids.length]));
    expectedCounts.records = data.recordScope.length;
    const failures = {
        experimentList: [], experiments: [], contextList: [], contexts: [],
        recordContexts: [], methods: [], parts: [], sequences: [], records: missingRecords,
    };
    for (const issue of data.issues) {
        const type = issue.entityType === 'record' ? 'records' : issue.entityType + 's';
        ensure(failures[type]);
        failures[type].push({...issue, error: issue.code});
    }
    const scope = {
        mode: 'selection', rootParts: data.scope.rootPartIDs, relationMode: data.scope.relationMode,
        includedTypes: Object.keys(counts), counts, expectedCounts,
    };
    const requested = {
        experiments: expectedCounts.experiments, contexts: expectedCounts.contexts,
        methods: expectedCounts.methods, parts: expectedCounts.parts,
    };
    const snapshot = {
        source, startedAt: data.startedAt, finishedAt: data.finishedAt,
        settings: {relationshipScan: false}, pagination: {}, expected: requested, listed: requested, requested,
        experiments: data.experiments, contexts: data.contexts, methods: data.methods, parts: data.parts,
        records, failures,
        referenced: {
            contextIDs: data.expected.contexts, methodIDs: data.expected.methods, partIDs: data.expected.parts,
            externalReferences: collectExternalReferences(data.contexts),
        },
        logs: [`Selection roots: ${scope.rootParts.join(', ')}`, `Selection relation mode: ${scope.relationMode}`],
    };
    const coverage = {...data.relationshipCoverage, rootParts: scope.rootParts, relationMode: scope.relationMode};
    const manifest = {
        ...buildManifest(snapshot, {scope, relationshipCoverage: coverage}),
        schemaVersion: 6, dataVersion: data.dataVersion, expected: data.expected,
        recordScope: data.recordScope, relationshipCoverage: coverage,
    };
    return {snapshot, scope, counts, manifest, dataVersion: data.dataVersion, expandedAdditions: data.expandedAdditions};
}

export async function prepareTargetedPartExport({
    client, rootPartIDs, relationMode, signal, source = globalThis.location?.origin ?? '',
}) {
    const roots = [...new Set(rootPartIDs.map(Number))].sort((a, b) => a - b);
    if (!roots.length || !roots.every(validID))
        throw failure('invalid_selection_request');
    const {data} = await client.post(PART_EXPORT_PREPARE_PATH, {rootPartIDs: roots, relationMode}, {
        signal, timeout: PREPARE_TIMEOUT_MS,
    });
    validateObjects(data, roots, relationMode);
    return projectSelection(data, source);
}

export async function validateTargetedPartExport({client, dataVersion, signal}) {
    const {data} = await client.get(VERSION_PATH, {signal, timeout: 5000});
    if (!validVersion(data) || !VERSION_FIELDS.every(field => data[field] === dataVersion[field]))
        throw failure('selection_source_changed');
}
