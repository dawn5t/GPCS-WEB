import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { fetchMethodDocuments, createMethodDocumentArchive } from '../src/utils/methodDocuments.js';

test('batch freezes IDs, limits parallel requests and retries only failures', async () => {
  const ids = [1, 2, 3], calls = []; let active = 0, peak = 0, fail = true;
  const get = async url => {
    const id = Number(url.split('/').at(-1)); calls.push(id); active++; peak = Math.max(peak, active);
    await new Promise(resolve => setTimeout(resolve, 3)); active--;
    if (id === 2 && fail) throw { response: { data: new Blob(['{"detail":"Method 2: Step test failed"}']) } };
    return { data: new Blob([`# Method ${id}`]) };
  };
  const pending = fetchMethodDocuments(ids, 'md', {get}); ids.push(4);
  const first = await pending;
  assert.deepEqual(first.ids, ['1', '2', '3']); assert.equal(peak, 2);
  assert.deepEqual(first.documents.map(x => x.ID), ['1', '3']);
  assert.match(first.failures[0].message, /Step test failed/);
  fail = false;
  const second = await fetchMethodDocuments(first.ids, first.format, {get, previous: first});
  assert.deepEqual(calls, [1, 2, 3, 2]); assert.equal(second.documents.length, 3); assert.equal(second.failures.length, 0);
});

test('cancelled requests cannot publish late progress or results', async () => {
  const controller = new AbortController(); let resolve, updates = 0;
  const pending = fetchMethodDocuments([1], 'md', {signal: controller.signal,
    get: () => new Promise(r => {resolve = r;}), onProgress: () => updates++});
  controller.abort(); resolve({data: new Blob(['late'])});
  await assert.rejects(pending, {name: 'AbortError'}); assert.equal(updates, 0);
});

test('partial ZIP names each success and records failed selected IDs', async () => {
  const result = await createMethodDocumentArchive({ids:['1','2'], format:'md',
    documents:[{ID:'1', data:new Blob(['# 中文方法'])}], failures:[{ID:'2', message:'Missing method'}]});
  const zip = await JSZip.loadAsync(await result.data.arrayBuffer());
  assert.equal(await zip.file('method-1.md').async('string'), '# 中文方法');
  assert.equal(JSON.parse(await zip.file('failures.json').async('string'))[0].ID, '2');
  assert.equal(JSON.parse(await zip.file('manifest.json').async('string')).complete, false);
});

test('one successful method downloads directly with its ID', async () => {
  const data = new Blob(['%PDF-test']);
  const result = await createMethodDocumentArchive({ids:['4'], format:'pdf', documents:[{ID:'4',data}], failures:[]});
  assert.equal(result.data, data); assert.equal(result.fileName, 'method-4.pdf');
});
