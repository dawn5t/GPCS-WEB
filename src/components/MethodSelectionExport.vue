<script>
import axios from 'axios';
import { catalogDataContext } from '@/auth.js';
import { fetchMethodDocuments, createMethodDocumentArchive } from '@/utils/methodDocuments.js';
import { selectionExportLifecycle } from '@/utils/selectionExportLifecycle.js';

export default {
  props: { rootMethodIDs: { type: Array, required: true } },
  data() { return { format: 'md', state: 'idle', selection: null, controller: null, operationGeneration: 0,
    progress: {finished: 0, total: 0}, packagingPercent: 0, errorMessage: '', downloadUrl: '', downloadFileName: '' }; },
  computed: {
    busy() { return ['resolving', 'packaging'].includes(this.state); },
    dataContext() { return catalogDataContext.value; },
  },
  watch: { rootMethodIDs: {deep: true, handler() { this.clearPreview(); }}, dataContext() { this.clearPreview(); } },
  beforeUnmount() { this.clearPreview(); },
  methods: {
    ...selectionExportLifecycle(createMethodDocumentArchive),
    clearPreview() {
      this.operationGeneration++; this.controller?.abort(); this.controller = null;
      this.clearDownload(); this.selection = null; this.errorMessage = ''; this.state = 'idle';
    },
    async prepare(retry = false) {
      const previous = retry ? this.selection?.snapshot : null;
      const ids = previous?.ids ?? [...this.rootMethodIDs], format = previous?.format ?? this.format;
      this.controller?.abort(); const controller = new AbortController(); this.controller = controller;
      const generation = ++this.operationGeneration;
      this.clearDownload(); this.errorMessage = ''; this.state = 'resolving';
      this.progress = {finished: previous?.documents.length ?? 0, total: ids.length};
      try {
        const snapshot = await fetchMethodDocuments(ids, format, {previous, signal: controller.signal,
          get: (...args) => axios.get(...args),
          onProgress: progress => { if (generation === this.operationGeneration) this.progress = progress; },
        });
        if (generation !== this.operationGeneration) return;
        this.selection = {snapshot}; this.state = 'preview';
      } catch (error) {
        if (generation !== this.operationGeneration) return;
        this.state = 'failed'; this.errorMessage = error.message;
      } finally { if (generation === this.operationGeneration) this.controller = null; }
    },
  },
};
</script>

<template>
  <section class="method-document-export" :aria-busy="busy">
    <p>{{ $t('methodExport.Scope') }}</p>
    <label>{{ $t('methodExport.Format') }}
      <select v-model="format" :disabled="busy" @change="clearPreview" data-testid="document-format">
        <option value="md">Markdown (.md)</option><option value="pdf">PDF (.pdf)</option><option value="docx">Word (.docx)</option>
      </select>
    </label>
    <p>{{ $t('methodExport.' + format) }}</p>
    <button v-if="!busy && !selection" class="gpcs-button" @click="prepare()" data-testid="prepare-documents">{{ $t('methodExport.Prepare') }}</button>
    <div v-if="busy" role="status">
      <p>{{ state === 'resolving' ? $t('methodExport.Progress', progress) : $t('methodExport.Packaging', {percent: packagingPercent}) }}</p>
      <button class="gpcs-button gpcs-button--secondary" @click="cancelPreparation" data-testid="cancel-documents">{{ $t('methodExport.Cancel') }}</button>
    </div>
    <p v-if="errorMessage" role="alert">{{ errorMessage }}</p>
    <div v-if="selection && !busy" class="method-document-result" aria-live="polite">
      <p>{{ $t('methodExport.Result', {success: selection.snapshot.documents.length, total: selection.snapshot.ids.length}) }}</p>
      <template v-if="selection.snapshot.failures.length">
        <p>{{ $t('methodExport.Partial') }}</p>
        <ul><li v-for="failure in selection.snapshot.failures" :key="failure.ID">#{{ failure.ID }}: {{ failure.message }}</li></ul>
        <button class="gpcs-button gpcs-button--secondary" @click="prepare(true)" data-testid="retry-documents">{{ $t('methodExport.Retry failures') }}</button>
      </template>
      <button v-if="selection.snapshot.documents.length && !downloadUrl" class="gpcs-button" @click="createArchive" data-testid="package-documents">{{ $t('methodExport.Generate') }}</button>
      <a v-if="downloadUrl" class="gpcs-button" :href="downloadUrl" :download="downloadFileName">{{ $t('methodExport.Download') }} — {{ downloadFileName }}</a>
    </div>
  </section>
</template>

<style scoped>
.method-document-export { display: grid; gap: 1rem; }
.method-document-export label { display: grid; gap: .5rem; }
.method-document-export select { padding: .7rem; font: inherit; }
.method-document-export p { margin: 0; }
.method-document-result { display: grid; gap: 1rem; }
.method-document-result ul { overflow-wrap: anywhere; }
.method-document-export .gpcs-button { justify-self: start; }
</style>
