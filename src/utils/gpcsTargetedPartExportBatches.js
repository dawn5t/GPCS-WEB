import {throwIfRequestAborted} from './requestAbort.js';

export const PREPARE_PATH = '/api/export/part-selection/prepare';
export const PREPARE_TIMEOUT_MS = 20000;
export const BATCH_HEADERS = {'X-GPCS-Selection-Batches': '1'};
export const OBJECT_TYPES = ['parts', 'experiments', 'contexts', 'methods'];

const VERSION_FIELDS = ['dataset', 'indexVersion', 'strengthPreferencesVersion'];
const BATCH_TIME_MS = 120000;
const BATCH_BYTES = 96 * 1024 ** 2;
const BATCH_REQUESTS = 128;
const ISSUE_ENTITY = {parts: 'part', experiments: 'experiment', contexts: 'context', methods: 'method'};
const MISSING_CODES = new Set(['missing', 'unreadable', 'identity_mismatch', 'invalid_detail']);
const SPLIT_REASONS = new Set([
    'measurement_projection', 'measurement_distribution', 'source_bytes', 'source_records', 'read_deadline',
]);

export function selectionFailure(code, fields) {
    return Object.assign(new Error(code), {code}, fields);
}

export function ensure(condition) {
    if (!condition) throw selectionFailure('invalid_selection_response');
}

export function validID(value) {
    return Number.isSafeInteger(value) && value > 0;
}

export function equalIDs(left, right) {
    return Array.isArray(left) && left.length === right.length && left.every((id, i) => id === right[i]);
}

export function validVersion(value) {
    return value && VERSION_FIELDS.every(field => typeof value[field] === 'string' && value[field] !== '');
}

export function sameVersion(left, right) {
    return validVersion(left) && VERSION_FIELDS.every(field => left[field] === right[field]);
}

function validIndex(value) {
    return Number.isSafeInteger(value) && value >= 0;
}

function validIDs(ids) {
    return Array.isArray(ids) && ids.every((id, i) => validID(id) && (i === 0 || ids[i - 1] < id));
}

function ensureScope(scope, request) {
    ensure(equalIDs(scope?.rootPartIDs, request.rootPartIDs) && scope.relationMode === request.relationMode);
}

function compareMatches(a, b) {
    return a[0] - b[0] || Number(a[1] === 'direct') - Number(b[1] === 'direct') || (a[2] ?? 0) - (b[2] ?? 0);
}

function validatePlan(plan, request) {
    ensureScope(plan.scope, request);
    ensure(validVersion(plan.dataVersion) && typeof plan.startedAt === 'string' && plan.startedAt);
    ensure(equalIDs(plan.expected?.parts, request.rootPartIDs) && equalIDs(plan.expected.sequences, request.rootPartIDs));
    ensure(Array.isArray(plan.relationshipCoverage?.issues) && plan.relationshipCoverage.issues.every(issue =>
        issue?.entityType === 'scope' && issue.ID === null && issue.code === 'identity_coverage_unknown'));
    ensure(plan.relationshipCoverage.status === (plan.relationshipCoverage.issues.length ? 'INCOMPLETE' : 'COMPLETE'));
    const expected = {};
    for (const entity of OBJECT_TYPES.slice(1)) {
        ensure(validIDs(plan.expected[entity]) && validIDs(plan.directExpected?.[entity]));
        expected[entity] = new Set(plan.expected[entity]);
        ensure(plan.directExpected[entity].every(id => expected[entity].has(id)));
        if (request.relationMode === 'direct') ensure(equalIDs(plan.directExpected[entity], plan.expected[entity]));
    }
    ensure(Array.isArray(plan.experimentEvidence) &&
        equalIDs(plan.experimentEvidence.map(item => item?.ID), plan.expected.experiments));
    const roots = new Set(request.rootPartIDs);
    for (const experiment of plan.experimentEvidence) {
        const {sourceRecords, records} = experiment;
        ensure(sourceRecords === null || validIndex(sourceRecords));
        ensure(Array.isArray(records) && records.length);
        let previousPosition = -1;
        const recordIDs = new Set();
        for (const record of records) {
            ensure(Array.isArray(record) && record.length === 5);
            const [position, id, contextID, methodID, matches] = record;
            ensure(validIndex(position) && position > previousPosition);
            ensure(id === null || (typeof id === 'string' && id.length && !recordIDs.has(id)));
            if (id !== null) recordIDs.add(id);
            previousPosition = position;
            ensure(contextID === null || expected.contexts.has(contextID));
            ensure(methodID === null || expected.methods.has(methodID));
            ensure(Array.isArray(matches) && matches.length && matches.every((match, index) =>
                Array.isArray(match) && match.length === 3 && roots.has(match[0])
                && ((match[1] === 'direct' && match[2] === null)
                    || (request.relationMode === 'context-expanded' && match[1] === 'context'
                        && validID(match[2]) && match[2] === contextID))
                && (index === 0 || compareMatches(matches[index - 1], match) < 0)));
        }
    }
    return new Map(plan.experimentEvidence.map(item => [item.ID, item]));
}

function* batches(plan, entity) {
    if (entity !== 'experiments') {
        const ids = plan.expected[entity];
        for (let index = 0; index < ids.length; index += 32) yield ids.slice(index, index + 32);
        return;
    }
    let ids = [];
    let selected = 0;
    let source = 0;
    for (const {ID, records, sourceRecords} of plan.experimentEvidence) {
        const alone = sourceRecords === null || sourceRecords > 12000 || records.length > 6000;
        if (ids.length && (alone || ids.length === 8 || selected + records.length > 6000 || source + sourceRecords > 12000)) {
            yield ids;
            ids = [];
            selected = 0;
            source = 0;
        }
        if (alone) {
            yield [ID];
        } else {
            ids.push(ID);
            selected += records.length;
            source += sourceRecords;
        }
    }
    if (ids.length) yield ids;
}

function validateEvidence(rows, ids, evidence) {
    const positions = new Map();
    let index = 0;
    for (const ID of ids) {
        const expected = evidence.get(ID).records;
        const selected = new Map();
        positions.set(ID, selected);
        for (const [position, id, context, method, matches] of expected) {
            const row = rows[index++];
            ensure(row?.experimentID === ID && row.sourcePosition === position && row.recordID === id
                && row.contextID === context && row.methodID === method && Array.isArray(row.matches));
            ensure(row.matches.length === matches.length && row.matches.every(match =>
                match && validID(match.rootPartID) && ['context', 'direct'].includes(match.kind)
                && (match.contextID === null || validID(match.contextID))));
            const actual = row.matches.map(match => [match.rootPartID, match.kind, match.contextID]).sort(compareMatches);
            ensure(actual.every((match, pos) => equalIDs(match, matches[pos])));
            selected.set(position, row);
        }
    }
    ensure(index === rows.length);
    return positions;
}

function linkedID(value) {
    if (typeof value === 'string' && /^[0-9]{1,20}$/.test(value)) value = Number(value);
    return value === null || value === '' || (Number.isSafeInteger(value) && value <= 0) ? null : value;
}

function verifyExperimentDetails(experiments, positions) {
    for (const experiment of experiments) {
        const rows = [...positions.get(experiment.ID).values()]
            .filter(row => row.recordIndex !== null).sort((a, b) => a.recordIndex - b.recordIndex);
        const method = experiment.methodID === 'None' ? null : linkedID(experiment.methodID);
        ensure(Array.isArray(experiment.records) && experiment.records.length === rows.length);
        for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            const record = experiment.records[i];
            ensure(validID(row.recordIndex) && (i === 0 || rows[i - 1].recordIndex < row.recordIndex));
            ensure(record?.ID === (row.recordID ?? '') && linkedID(record.contextID) === row.contextID
                && method === row.methodID);
            ensure(row.matches.every(match => match.kind !== 'direct'
                || (Array.isArray(record.partIDs) && record.partIDs.some(ID => linkedID(ID) === match.rootPartID))));
        }
    }
}

function issueKey(issue) {
    return JSON.stringify([issue.entityType, issue.ID, issue.code, issue.recordID, issue.sourcePosition]);
}

function validateBatch(data, request, entity, ids, version, evidence) {
    ensure(data?.kind === 'batch' && data.batch?.entity === entity && equalIDs(data.batch.ids, ids));
    ensureScope(data.scope, request);
    ensure(validVersion(data.dataVersion));
    if (!sameVersion(data.dataVersion, version)) throw selectionFailure('selection_source_changed');
    ensure(typeof data.finishedAt === 'string' && data.finishedAt);
    const requested = new Set(ids);
    const present = new Set();
    for (const kind of OBJECT_TYPES) {
        ensure(Array.isArray(data[kind]));
        if (kind !== entity) {
            ensure(!data[kind].length);
            continue;
        }
        for (const object of data[kind]) {
            const id = object?.ID;
            ensure(requested.has(id) && !present.has(id));
            present.add(id);
        }
    }
    ensure(Array.isArray(data.recordScope));
    const positions = entity === 'experiments' ? validateEvidence(data.recordScope, ids, evidence) : null;
    if (positions) verifyExperimentDetails(data.experiments, positions);
    else ensure(data.recordScope.length === 0);
    const missing = new Set();
    const unverified = new Set();
    const validateIssue = issue => {
        ensure(requested.has(issue?.ID) && typeof issue.code === 'string' && issue.code);
        if (issue.entityType === ISSUE_ENTITY[entity]) {
            if (MISSING_CODES.has(issue.code)) {
                ensure(!present.has(issue.ID));
                missing.add(issue.ID);
            }
        } else {
            const row = positions?.get(issue.ID)?.get(issue.sourcePosition);
            ensure(issue.entityType === 'record' && row && row.recordID === issue.recordID);
            if (issue.code === 'unverified_record') {
                ensure(row.recordIndex === null);
                unverified.add(row);
            }
        }
    };
    ensure(Array.isArray(data.issues) && Array.isArray(data.coverageIssues));
    data.issues.forEach(validateIssue);
    ensure(ids.every(id => present.has(id) || (entity !== 'parts' && missing.has(id))));
    for (const row of data.recordScope) {
        if (row.recordIndex === null) ensure(missing.has(row.experimentID) || unverified.has(row));
        else ensure(present.has(row.experimentID));
    }
    const coverage = new Set(data.coverageIssues.map(issue => { validateIssue(issue); return issueKey(issue); }));
    const issues = new Set(data.issues.map(issueKey));
    ensure([...coverage].every(key => issues.has(key)));
    ensure(data.issues.every(issue => !['unverified_record', 'unverified_structure'].includes(issue.code)
        || coverage.has(issueKey(issue))));
}

function canSplit(error) {
    const {status, data} = error?.response ?? {};
    const detail = data?.detail;
    return (status === 413 && detail?.code === 'selection_response_too_large')
        || ((status === 413 || status === 503) && detail?.code === 'selection_read_budget_exceeded'
            && SPLIT_REASONS.has(detail.reason));
}

function expandedAdditions(data, directExpected) {
    if (data.scope.relationMode === 'direct') return {records: 0, experiments: 0, contexts: 0, methods: 0};
    const result = {records: data.recordScope.filter(row =>
        row.recordIndex !== null && row.matches.every(match => match.kind !== 'direct')).length};
    for (const entity of OBJECT_TYPES.slice(1)) {
        const direct = new Set(directExpected[entity]);
        result[entity] = data[entity].filter(item => !direct.has(item.ID)).length;
    }
    return result;
}

export async function collectTargetedPartExportBatches({
    response, request, client, signal, started, onProgress, validateVersion, complete,
}) {
    const controller = new AbortController();
    const cancel = () => controller.abort(signal.reason);
    if (signal?.aborted) cancel();
    signal?.addEventListener('abort', cancel, {once: true});
    const deadline = started + BATCH_TIME_MS;
    let expired = false;
    const timer = setTimeout(() => {
        expired = true;
        controller.abort();
    }, Math.max(0, deadline - performance.now()));
    const overTime = () => expired || performance.now() >= deadline;
    const check = () => {
        if (overTime()) throw selectionFailure('selection_batch_total_exceeded');
        throwIfRequestAborted(controller.signal);
    };
    let bytes = 0;
    let requests = 1;
    function charge(result) {
        check();
        const raw = result.headers?.get?.('x-gpcs-selection-bytes') ?? result.headers?.['x-gpcs-selection-bytes'];
        const size = Number(raw);
        ensure(typeof raw === 'string' && /^[1-9][0-9]*$/.test(raw) && Number.isSafeInteger(size));
        bytes += size;
        if (bytes > BATCH_BYTES) throw selectionFailure('selection_batch_total_exceeded');
    }
    const plan = response.data;
    try {
        charge(response);
        const evidence = validatePlan(plan, request);
        const data = {
            scope: plan.scope, dataVersion: plan.dataVersion, startedAt: plan.startedAt, expected: plan.expected,
            parts: [], experiments: [], contexts: [], methods: [], recordScope: [], issues: [],
        };
        const coverage = new Map();
        const addCoverage = issues => {
            for (const issue of issues) coverage.set(issueKey(issue), issue);
        };
        addCoverage(plan.relationshipCoverage.issues);
        const total = OBJECT_TYPES.reduce((sum, entity) => sum + plan.expected[entity].length, 0);
        let completed = 0;
        onProgress?.({completed, total});

        async function read(entity, ids) {
            check();
            if (++requests > BATCH_REQUESTS) throw selectionFailure('selection_batch_total_exceeded');
            let result;
            try {
                result = await client.post(PREPARE_PATH, {
                    ...request, batch: {entity, ids, dataVersion: data.dataVersion},
                }, {headers: BATCH_HEADERS, signal: controller.signal, timeout: PREPARE_TIMEOUT_MS});
            } catch (error) {
                check();
                if (!canSplit(error)) throw error;
                if (ids.length === 1)
                    throw selectionFailure('selection_batch_item_too_large', {entity, ID: ids[0]});
                const middle = Math.floor(ids.length / 2);
                await read(entity, ids.slice(0, middle));
                await read(entity, ids.slice(middle));
                return;
            }
            charge(result);
            const batch = result.data;
            validateBatch(batch, request, entity, ids, data.dataVersion, evidence);
            data[entity].push(...batch[entity]);
            for (const record of batch.recordScope) data.recordScope.push(record);
            for (const issue of batch.issues) data.issues.push(issue);
            addCoverage(batch.coverageIssues);
            data.finishedAt = batch.finishedAt;
            completed += ids.length;
            onProgress?.({completed, total});
        }

        for (const entity of OBJECT_TYPES) {
            for (const ids of batches(plan, entity)) await read(entity, ids);
            data[entity].sort((a, b) => a.ID - b.ID);
        }
        data.relationshipCoverage = {status: coverage.size ? 'INCOMPLETE' : 'COMPLETE', issues: [...coverage.values()]};
        data.expandedAdditions = expandedAdditions(data, plan.directExpected);
        check();
        await validateVersion({client, dataVersion: data.dataVersion, signal: controller.signal});
        check();
        const selection = complete(data);
        check();
        return selection;
    } catch (error) {
        if (overTime()) throw selectionFailure('selection_batch_total_exceeded');
        throw error;
    } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', cancel);
    }
}
