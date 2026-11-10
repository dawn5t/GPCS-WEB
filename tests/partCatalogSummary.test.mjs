import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogStrength } from '../src/utils/partCatalogSummary.js';
import { normalizeMeasurements, selectStrength } from '../src/utils/partStrength.js';

const record = (value, extra = {}) => ({
    measure: { value, unit: 'RPU' },
    environment: [{ name: 'strain', value: 'E. coli MG1655' }, { name: 'time', value: 5, unit: 'h' }],
    ...extra,
});
test('catalog preserves zero and conditions from the same selected measurement', () => {
    const result = catalogStrength({ ID: 1, strengthSummary: { version: 1, selectionOutcome: 'first-valid-default', measurement: record(0) } });
    assert.equal(result.measurement.value, 0);
    assert.equal(result.measurement.unit, 'RPU');
    assert.equal(result.measurement.strain, 'E. coli MG1655');
    assert.equal(result.measurement.conditions[1].value, 5);
});
test('unavailable and ambiguous defaults are not replaced by arbitrary values', () => {
    for (const reason of ['default-unavailable', 'default-ambiguous', 'no-valid-measurements']) {
        const result = catalogStrength({ strengthSummary: { version: 1, selectionOutcome: reason, measurement: null }, properties: { strength: [record(1)] } });
        assert.equal(result.measurement, null);
        assert.equal(result.reason, reason);
    }
});
test('exact-ID detail uses configured default ahead of the first record', () => {
    const result = catalogStrength({
        properties: { strength: [record(1), record(2, { measurementID: 'chosen', measurementIdentityScope: 'content' })] },
        strengthDisplayDefault: { version: 1, status: 'selected', measurementID: 'chosen' },
    });
    assert.equal(result.measurement.value, 2);
});
test('old API without summary stays usable without inventing strength', () => {
    assert.deepEqual(catalogStrength({ ID: 1 }), { measurement: null, reason: 'summary-unavailable' });
    assert.equal(catalogStrength({ properties: { strength: [record('bad'), record(3)] } }).measurement.value, 3);
});
test('backend eligibility prevents coerced bool values from becoming numeric defaults', () => {
    const measurements = normalizeMeasurements({ properties: { strength: [record(1, { displayEligible: false }), record(0)] } });
    assert.equal(selectStrength({ measurements }).measurement.value, 0);
    assert.equal(catalogStrength({ strengthSummary: { version: 1, measurement: record(1, { displayEligible: false }) } }).measurement, null);
});
