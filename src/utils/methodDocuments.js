const formats = new Set(['md', 'pdf', 'docx']);
const MAX_BATCH_BYTES = 100_000_000;

async function failureMessage(error) {
  let data = error?.response?.data;
  if (data instanceof Blob) {
    try { data = JSON.parse(await data.text()); } catch { data = null; }
  }
  return typeof data?.detail === 'string' ? data.detail : error?.message || 'Document request failed';
}

/** Frozen selection, at most two conversions, and explicit partial outcomes. */
export async function fetchMethodDocuments(selectedIDs, format, {get, signal, onProgress = () => {}, previous} = {}) {
  if (!formats.has(format)) throw new Error('Unsupported document format');
  const ids = [...new Set(selectedIDs.map(String))];
  if (!ids.length || ids.some(id => !/^[1-9]\d*$/.test(id))) throw new Error('Invalid method selection');
  const retained = previous?.format === format ? previous.documents.filter(item => ids.includes(item.ID)) : [];
  const documents = new Map(retained.map(item => [item.ID, item])), failures = new Map();
  const pending = ids.filter(id => !documents.has(id)); let cursor = 0, finished = documents.size;
  let bytes = retained.reduce((sum, item) => sum + item.data.size, 0);
  const check = () => { if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError'); };
  async function worker() {
    while (cursor < pending.length) {
      check(); const ID = pending[cursor++];
      try {
        const response = await get(`/api/method/document/${encodeURIComponent(ID)}`, {
          params: {format}, responseType: 'blob', timeout: 45000, signal,
        });
        check();
        if (!(response.data instanceof Blob) || response.data.size === 0) throw new Error('Empty document response');
        if (response.data.size > 20_000_000 || bytes + response.data.size > MAX_BATCH_BYTES)
          throw new Error('Export size limit reached. Select fewer methods.');
        bytes += response.data.size; documents.set(ID, {ID, data: response.data});
      } catch (error) {
        check(); const message = await failureMessage(error); check(); failures.set(ID, {ID, message});
      }
      check(); onProgress({finished: ++finished, total: ids.length});
    }
  }
  await Promise.all([worker(), worker()]); check();
  return {ids, format, documents: ids.filter(id => documents.has(id)).map(id => documents.get(id)),
    failures: ids.filter(id => failures.has(id)).map(id => failures.get(id))};
}

export async function createMethodDocumentArchive(snapshot, {onProgress = () => {}} = {}) {
  if (!snapshot.documents.length) throw new Error('No successful documents to download');
  if (snapshot.ids.length === 1 && !snapshot.failures.length) {
    return {data: snapshot.documents[0].data, fileName: `method-${snapshot.ids[0]}.${snapshot.format}`};
  }
  const {default: JSZip} = await import('jszip');
  const zip = new JSZip();
  for (const document of snapshot.documents) zip.file(`method-${document.ID}.${snapshot.format}`, await document.data.arrayBuffer());
  zip.file('manifest.json', JSON.stringify({ids: snapshot.ids, format: snapshot.format,
    complete: snapshot.failures.length === 0, successfulIDs: snapshot.documents.map(item => item.ID)}, null, 2));
  if (snapshot.failures.length) zip.file('failures.json', JSON.stringify(snapshot.failures, null, 2));
  const data = await zip.generateAsync({type:'blob', compression:'DEFLATE'}, info => onProgress(info.percent));
  return {data, fileName:`methods-${snapshot.format}${snapshot.failures.length ? '-partial' : ''}.zip`};
}
