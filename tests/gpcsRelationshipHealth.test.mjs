import assert from 'node:assert/strict';
import test from 'node:test';

import { buildManifest } from '../src/utils/gpcsExportFiles.js';
import {
  buildGpcsRelationshipIndex,
  selectContextRelationships,
  selectPartRelationships,
} from '../src/utils/gpcsRelationshipIndex.js';
import {
  assessContextRelationshipHealth,
  assessPartRelationshipHealth,
} from '../src/utils/gpcsRelationshipHealth.js';
import {
  createPhase2CRelationshipSnapshot,
  createRelationshipSnapshot,
} from './helpers/gpcsRelationshipFixtures.mjs';

function assess(snapshot, partID) {
  const index = buildGpcsRelationshipIndex(snapshot);
  const relationships = selectPartRelationships(index, partID);
  const manifest = buildManifest(snapshot);
  return assessPartRelationshipHealth({
    partID,
    relationships,
    index,
    manifest,
  });
}

function assessContext(snapshot, contextID) {
  const index = buildGpcsRelationshipIndex(snapshot);
  const relationships = selectContextRelationships(index, contextID);
  const manifest = buildManifest(snapshot);
  return assessContextRelationshipHealth({
    contextID,
    relationships,
    index,
    manifest,
  });
}

test('keeps the current Part available when an unrelated Part fails', () => {
  const snapshot = createRelationshipSnapshot();
  snapshot.requested.parts = 4;
  snapshot.failures.parts.push({ ID: 1219, error: 'HTTP 500' });

  const health = assess(snapshot, 3);

  assert.equal(health.status, 'available');
  assert.equal(health.currentPartFailed, false);
  assert.equal(health.hasCoverageWarning, true);
  assert.equal(health.issueCount, 1);
  assert.equal(health.uniqueFailureCount, 1);
});

test('deduplicates repeated Context failure entries into one failed object', () => {
  const snapshot = createRelationshipSnapshot();
  snapshot.requested.contexts = 2;
  snapshot.failures.contexts.push({ ID: 839, error: 'HTTP 404' });
  snapshot.failures.recordContexts.push({
    ID: 839,
    error: 'Referenced Context was not exported',
  });

  const health = assess(snapshot, 3);

  assert.equal(health.status, 'available');
  assert.equal(health.issueCount, 2);
  assert.equal(health.uniqueFailureCount, 1);
  assert.equal(health.contextCoverageIncomplete, true);
  assert.deepEqual(health.coverage.contexts, { loaded: 1, requested: 2 });
});

test('marks the current Part affected when its evidence lacks a Context', () => {
  const snapshot = createRelationshipSnapshot();
  snapshot.contexts = [];
  snapshot.failures.contexts.push({ ID: 2, error: 'HTTP 404' });
  snapshot.failures.recordContexts.push({
    ID: 2,
    error: 'Referenced Context was not exported',
  });

  const health = assess(snapshot, 3);

  assert.equal(health.status, 'affected');
  assert.equal(health.affectedEvidenceCount, 1);
  assert.equal(health.currentPartFailed, false);
});

test('marks an explicitly failed current Part as affected', () => {
  const snapshot = createRelationshipSnapshot();
  snapshot.parts = snapshot.parts.filter(part => part.ID !== 3);
  snapshot.failures.parts.push({ ID: 3, error: 'HTTP 500' });

  const health = assess(snapshot, 3);

  assert.equal(health.status, 'affected');
  assert.equal(health.currentPartFailed, true);
});

test('uses an empty state when no known relationships exist', () => {
  const health = assess(createRelationshipSnapshot(), 999);

  assert.equal(health.status, 'empty');
  assert.equal(health.hasCoverageWarning, false);
});

test('does not treat a sequence-only export failure as a relationship warning', () => {
  const snapshot = createRelationshipSnapshot();
  snapshot.parts[0].sequence = '';

  const health = assess(snapshot, 3);

  assert.equal(health.status, 'available');
  assert.equal(health.hasCoverageWarning, false);
  assert.equal(health.issueCount, 0);
  assert.equal(health.uniqueFailureCount, 0);
});

test('keeps a Context available when an unrelated Part fails', () => {
  const snapshot = createPhase2CRelationshipSnapshot();
  snapshot.requested.parts = 6;
  snapshot.failures.parts.push({ ID: 1219, error: 'HTTP 500' });

  const health = assessContext(snapshot, 2);

  assert.equal(health.status, 'available');
  assert.equal(health.currentContextFailed, false);
  assert.equal(health.affectedRelationshipCount, 0);
  assert.equal(health.hasCoverageWarning, true);
});

test('marks a Context affected when its structural or Record Parts are missing', () => {
  const snapshot = createPhase2CRelationshipSnapshot();
  snapshot.parts = snapshot.parts.filter(part =>
    part.ID !== 4 && part.ID !== 5);

  const health = assessContext(snapshot, 2);

  assert.equal(health.status, 'affected');
  assert.equal(health.currentContextFailed, false);
  assert.equal(health.affectedStructuralPartCount, 1);
  assert.equal(health.affectedRecordPartCount, 1);
  assert.equal(health.affectedEvidenceCount, 0);
  assert.equal(health.affectedRelationshipCount, 2);
});

test('marks a Context affected when a Record relationship lacks a Method', () => {
  const snapshot = createPhase2CRelationshipSnapshot();
  snapshot.methods = snapshot.methods.filter(method => method.ID !== 7);

  const health = assessContext(snapshot, 2);

  assert.equal(health.status, 'affected');
  assert.equal(health.currentContextFailed, false);
  assert.equal(health.affectedEvidenceCount, 1);
  assert.equal(health.affectedRelationshipCount, 1);
});

test('marks a Context unavailable in the relationship snapshot as affected', () => {
  const snapshot = createPhase2CRelationshipSnapshot();
  snapshot.contexts = snapshot.contexts.filter(context => context.ID !== 2);
  snapshot.failures.contexts.push({ ID: 2, error: 'HTTP 404' });

  const health = assessContext(snapshot, 2);

  assert.equal(health.status, 'affected');
  assert.equal(health.currentContextFailed, true);
  assert.equal(health.hasCoverageWarning, true);
});

test('uses an empty Context state when the loaded Context has no relationships', () => {
  const snapshot = createRelationshipSnapshot();
  snapshot.contexts.push({
    ID: 20,
    name: 'Empty Context',
    unit: {
      references: [],
      subunits: [],
    },
    references: [],
  });
  snapshot.expected.contexts = 2;
  snapshot.listed.contexts = 2;
  snapshot.requested.contexts = 2;

  const health = assessContext(snapshot, 20);

  assert.equal(health.status, 'empty');
  assert.equal(health.currentContextFailed, false);
  assert.equal(health.hasCoverageWarning, false);
});
