import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeFeatures, toDisplayRange, getFeatureSequence, complementSequence, reverseComplement, assignFeatureLanes, clipFeatureTracks } from '../src/utils/sequenceFeatures.js';

test('value annotations without persisted IDs use distinct keys and preserve copy behavior', () => {
    const record = { label: 'SD1', type: 'RBS', strand: 1, segments: [{ start: 1, stop: 4 }],
        status: 'imported', coordinateSystem: 'zero-based-half-open' };
    const part = { sequence: 'ACGTACGT', features: [record, structuredClone(record)] };
    const features = normalizeFeatures(part);
    assert.deepEqual(features.map(feature => feature.id), ['feature-0', 'feature-1']);
    assert.ok(features.every(feature => feature.mappable));
    assert.equal(getFeatureSequence(part.sequence, features[1], 'feature'), 'CGT');
    assert.equal('id' in record, false);
    assert.equal(normalizeFeatures({ ...part, features: [{ ...record, status: 'stale' }] })[0].mappable, false);
});

test('partial, stale, incompatible versions and sequence hashes cannot be mapped or copied', () => {
    const part = { sequence: 'ACGTACGT', featuresVersion: 1, sequenceSha256: 'current', featureCoordinateSystem: 'zero-based-half-open' };
    for (const record of [
        { status: 'partial' }, { status: 'stale' }, { sequenceSha256: 'old' },
    ]) {
        const [feature] = normalizeFeatures({ ...part, features: [{ start: 0, stop: 4, ...record }] });
        assert.equal(feature.mappable, false);
        assert.equal(getFeatureSequence(part.sequence, feature), null);
    }
    assert.equal(normalizeFeatures({ ...part, featuresVersion: 2, features: [{ start: 0, stop: 4 }] })[0].mappable, false);
    assert.equal(normalizeFeatures({ ...part, features: [{ start: 0, stop: 4, status: 'imported', sequenceSha256: 'current' }] })[0].mappable, true);
});

test('an explicitly declared six-base feature keeps offsets and displays inclusive bases', () => {
    const raw = { id: 'rbs', label: 'RBS', start: 4, stop: 10, strand: 1, status: 'curated' };
    const [feature] = normalizeFeatures({ sequence: 'ACGTACGTACGT', featureCoordinateSystem: 'zero-based-half-open', features: [raw] });
    assert.deepEqual(feature.segments, [{ start: 4, stop: 10 }]);
    assert.deepEqual(toDisplayRange(feature.segments[0]), { start: 5, end: 10, length: 6 });
    assert.equal(feature.mappable, true);
    assert.equal(feature.raw, raw);
    assert.equal(feature.sourceStatus, 'curated');
});

test('overlapping features use separate lanes and only the true directional terminal has an arrow', () => {
    const features = normalizeFeatures({ sequence: 'A'.repeat(100), featureCoordinateSystem: 'zero-based-half-open', features: [
        { id: 'forward', start: 10, stop: 70, strand: 1 },
        { id: 'reverse', start: 15, stop: 65, strand: -1 },
        { id: 'joined', segments: [{ start: 2, stop: 5 }, { start: 30, stop: 34 }], strand: -1 },
        { id: 'unknown', start: 80, stop: 90 },
    ] });
    const lanes = assignFeatureLanes(features);
    assert.notEqual(lanes.find(item => item.feature.id === 'forward').lane, lanes.find(item => item.feature.id === 'reverse').lane);
    const first = clipFeatureTracks(lanes, 0, 40);
    assert.equal(first.find(item => item.feature.id === 'forward').terminal, 0);
    assert.equal(first.find(item => item.feature.id === 'reverse').terminal, -1);
    assert.deepEqual(first.filter(item => item.feature.id === 'joined').map(item => item.terminal), [-1, 0]);
    const last = clipFeatureTracks(lanes, 40, 80);
    assert.equal(last.find(item => item.feature.id === 'forward').terminal, 1);
    assert.equal(last.find(item => item.feature.id === 'reverse').terminal, 0);
    assert.deepEqual(last.find(item => item.feature.id === 'forward').segment, { start: 40, stop: 70 });
    assert.equal(clipFeatureTracks(lanes, 80, 100)[0].terminal, 0);
});

test('joined feature copying respects gaps, negative direction, IUPAC, and unknown strand', () => {
    const sequence = 'ACGTACGTACGT';
    const part = { sequence, featureCoordinateSystem: 'zero-based-half-open', features: [
        { segments: [{ start: 1, stop: 4 }, { start: 8, stop: 10 }], strand: -1 },
        { start: 0, stop: 3, strand: 'unknown' },
    ] };
    const [negative, unknown] = normalizeFeatures(part);
    assert.equal(getFeatureSequence(sequence, negative, 'reference'), 'CGTAC');
    assert.equal(getFeatureSequence(sequence, negative, 'feature'), 'GTACG');
    assert.equal(getFeatureSequence(sequence, unknown, 'reference'), 'ACG');
    assert.equal(getFeatureSequence(sequence, unknown, 'feature'), null);
    assert.equal(complementSequence('ACGTRYSWKMBDHVN'), 'TGCAYRSWMKVHDBN');
    assert.equal(reverseComplement('acgtryswkmbdhvn'), 'nbdhvkmwsryacgt');
    assert.equal(getFeatureSequence('ACGT', normalizeFeatures({ sequence: 'ACGT', regions: [{ start: 0, stop: 2 }] })[0]), null);
});

test('legacy and undeclared coordinates stay visible but cannot be mapped as verified positions', () => {
    const raw = { start: 0, stop: 6, annotation: 'Historical label', strand: -1 };
    const [legacy] = normalizeFeatures({ sequence: 'ACGTAC', regions: [raw] });
    assert.equal(legacy.label, 'Historical label');
    assert.equal(legacy.mappable, false);
    assert.equal(legacy.status, 'unverified');
    assert.deepEqual(legacy.segments, [{ start: 0, stop: 6 }]);
    assert.ok(legacy.diagnostics.includes('coordinate-system-unverified'));
    assert.equal(normalizeFeatures({ sequence: 'ACGTAC', features: [raw] })[0].mappable, false);
    assert.equal(normalizeFeatures({ sequence: 'ACGTAC', featureCoordinateSystem: 'zero-based-half-open', regions: [raw] })[0].mappable, true);
});

test('single bases at either sequence end are valid; malformed bounds are preserved and rejected', () => {
    const features = normalizeFeatures({ sequence: 'ACGTAC', featureCoordinateSystem: 'zero-based-half-open', features: [
        { start: 0, stop: 1 }, { start: 5, stop: 6 },
        { start: -1, stop: 2 }, { start: 4, stop: 7 }, { start: 2.5, stop: 4 },
        { start: '1', stop: 3 }, { start: 3, stop: 3 }, { start: 4, stop: 2 },
        { segments: [] },
    ] });
    assert.deepEqual(features.map(feature => feature.mappable), [true, true, false, false, false, false, false, false, false]);
    assert.deepEqual(toDisplayRange(features[1].segments[0]), { start: 6, end: 6, length: 1 });
    assert.deepEqual(features[2].segments, [{ start: -1, stop: 2 }]);
    assert.equal(features[3].status, 'invalid');
});

test('ambiguous compound order, overlapping segments and sequence whitespace cannot silently change copied bases', () => {
    const sequence = 'ACGTACGTACGT';
    const features = normalizeFeatures({ sequence, featureCoordinateSystem: 'zero-based-half-open', features: [
        { segments: [{ start: 8, stop: 10 }, { start: 1, stop: 4 }], strand: 1 },
        { segments: [{ start: 1, stop: 5 }, { start: 4, stop: 8 }], strand: 1 },
    ] });
    for (const feature of features) {
        assert.equal(feature.mappable, false);
        assert.equal(getFeatureSequence(sequence, feature), null);
        assert.ok(feature.diagnostics.includes('unsupported-compound-order'));
    }
    assert.deepEqual(features[0].segments, [{ start: 8, stop: 10 }, { start: 1, stop: 4 }]);
    const [whitespace] = normalizeFeatures({ sequence: 'AC GT', featureCoordinateSystem: 'zero-based-half-open', features: [{ start: 0, stop: 4 }] });
    assert.equal(whitespace.mappable, false);
    assert.ok(whitespace.diagnostics.includes('non-iupac-sequence'));
});

test('explicit unverified, invalid or stale source statuses block exact mapping despite declared coordinates', () => {
    const sequence = 'ACGTAC';
    const features = normalizeFeatures({ sequence, featureCoordinateSystem: 'zero-based-half-open', features:
        ['unverified', 'invalid', 'stale', 'putative'].map(status => ({ status, start: 0, stop: 3, strand: 1 })),
    });
    assert.deepEqual(features.map(feature => feature.mappable), [false, false, false, true]);
    assert.equal(getFeatureSequence(sequence, features[0]), null);
    assert.equal(features[2].sourceStatus, 'stale');
    assert.ok(features[2].diagnostics.includes('source-status-unverified'));
});
