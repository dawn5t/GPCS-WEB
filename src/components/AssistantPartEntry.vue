<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { partDraftNeedsPreflight } from '../utils/assistantPartDraft.js'
import SingleFileInput from './SingleFileInput.vue'

const props = defineProps({ state: Object, targetLabel: String, contextKey: String })
const emit = defineEmits(['create', 'edit', 'confirm', 'recover', 'recheck', 'new'])
const { t, te } = useI18n()
const fieldNames = ['name', 'functionality', 'note']
const functionalityLabels = { promoter: 'Promoter', RBS: 'Ribosome binding site', CDS: 'Coding sequence', terminator: 'Terminator' }
const fields = reactive({ name: '', functionality: '', note: '' })
const file = ref(null)
const localErrors = ref([])
const form = ref(null)
const replacing = ref(false)
const draft = computed(() => props.state.draft)
const target = computed(() => draft.value?.targetLabel || props.targetLabel)
const locked = computed(() => ['confirm_unknown', 'status_unavailable'].includes(props.state.error))
const canCreate = computed(() => !props.state.draftId || props.state.canRetryCreate)
const editable = computed(() => draft.value ? draft.value.status !== 'confirmed' : canCreate.value)
const modified = computed(() => !!draft.value && fieldNames.some(field => fields[field] !== draft.value.fields[field]))
const matchedLabel = computed(() => draft.value?.source.matchedLabel && draft.value.source.matchedLabel === draft.value.fields.name ? draft.value.source.matchedLabel : null)
const receipt = computed(() => draft.value?.receipt)
const previousReports = computed(() => draft.value?.previousReceipts.filter(receipt => receipt.reportUrl) ?? [])
const detailRoute = computed(() => receipt.value?.objectId ? { name: 'part', params: { ID: String(receipt.value.objectId) }, query: props.contextKey ? { context: props.contextKey } : {} } : null)

function setFields(current, previous) {
  for (const field of fieldNames) {
    if (!previous || fields[field] === previous[field]) fields[field] = current?.[field] ?? ''
  }
}

watch(draft, (current, previous) => {
  if (!current && !previous) return
  const keepEdits = current?.draftId === previous?.draftId && current?.status !== 'confirmed' && props.state.error === 'version_conflict'
  setFields(current?.fields, keepEdits ? previous.fields : null)
  file.value = null
  localErrors.value = []
  replacing.value = false
}, { immediate: true })

watch(() => props.state.invalidFields, invalid => {
  if (invalid.length) focusInvalid(invalid[0])
})

function fieldError(field) {
  if (localErrors.value.includes(field) || props.state.invalidFields.includes(field)) return t('assistant.partEntry.validation.' + field)
  return draft.value?.issues.find(issue => issue.location === field)?.detail ?? ''
}

function errorText(code) {
  const key = 'assistant.partEntry.errors.' + code
  if (te(key)) return t(key)
  const common = 'assistant.experimentDraft.errors.' + code
  return te(common) ? t(common) : t('assistant.upload.errors.' + code)
}

function changeFile(event) {
  file.value = event.target.files[0] || null
  clearLocalError('file')
}

function clearLocalError(field) { localErrors.value = localErrors.value.filter(invalid => invalid !== field) }

async function focusInvalid(field) {
  await nextTick()
  form.value?.querySelector(`#part-draft-${field}`)?.focus()
}

function submit() {
  if (!editable.value || props.state.busy || locked.value || replacing.value || (draft.value && !modified.value)) return
  const invalid = []
  if (!draft.value && !/\.gbk?$/i.test(file.value?.name ?? '')) invalid.push('file')
  if (!fields.name.trim()) invalid.push('name')
  if (!Object.hasOwn(functionalityLabels, fields.functionality)) invalid.push('functionality')
  localErrors.value = invalid
  if (invalid.length) { focusInvalid(invalid[0]); return }
  if (draft.value) emit('edit', draft.value.version, fields)
  else emit('create', file.value, fields)
}

function functionalityText(value) {
  return Object.hasOwn(functionalityLabels, value) ? t('part.functionalities.' + functionalityLabels[value]) : value
}
</script>

<template>
  <section class="research-assistant__upload" aria-labelledby="assistant-part-title">
    <h3 id="assistant-part-title">{{ $t('assistant.partEntry.title') }}</h3>
    <p v-if="target" class="research-assistant__meta">{{ $t('assistant.upload.target', { name: target }) }}</p>
    <div role="status">
      <p v-if="state.busy">{{ $t('assistant.partEntry.busy.' + state.busy) }}</p>
      <p v-if="state.error">{{ errorText(state.error) }}</p>
    </div>
    <div class="research-assistant__draft">
      <template v-if="draft">
        <dl class="research-assistant__draft-meta">
          <dt>{{ $t('assistant.experimentDraft.version') }}</dt><dd data-testid="part-draft-version">{{ draft.version }}</dd>
          <dt>{{ $t('assistant.experimentDraft.sourceFile') }}</dt><dd>{{ draft.source.fileName }}</dd>
          <dt>{{ $t('assistant.partEntry.fileSize') }}</dt><dd>{{ $t('assistant.partEntry.bytes', { size: draft.source.size }) }}</dd>
          <dt>SHA-256</dt><dd data-testid="part-draft-sha256"><code>{{ draft.source.sha256 }}</code></dd>
        </dl>
        <p v-if="matchedLabel && fields.name === matchedLabel" data-testid="part-draft-match">{{ $t('assistant.partEntry.labelMatched', { name: matchedLabel }) }}</p>
        <p data-testid="part-draft-status" role="status">{{ $t('assistant.partEntry.status.' + draft.status) }}</p>
        <div v-if="draft.issues.length">
          <h4>{{ $t('assistant.experimentDraft.issues') }}</h4>
          <ul class="research-assistant__draft-list">
            <li v-for="(issue, index) in draft.issues" :key="index">{{ issue.detail }}</li>
          </ul>
        </div>
      </template>
      <form v-if="editable" ref="form" novalidate @submit.prevent="submit" @keydown.enter="event => { if (event.isComposing) event.preventDefault() }">
        <fieldset :disabled="Boolean(state.busy) || locked || replacing" class="assistant-part-entry__fields">
          <div v-if="!draft" class="gpcs-field" :aria-describedby="fieldError('file') ? 'part-draft-file-detail' : undefined">
            <label for="part-draft-file">{{ $t('assistant.partEntry.file') }}</label>
            <SingleFileInput id="part-draft-file" data-testid="part-draft-file" accept=".gb,.gbk" :filename="file?.name" :disabled="Boolean(state.busy) || locked" @change="changeFile" />
            <p v-if="fieldError('file')" id="part-draft-file-detail" class="gpcs-field-error">{{ fieldError('file') }}</p>
          </div>
          <div class="gpcs-field">
            <label for="part-draft-name">{{ $t('assistant.partEntry.fields.name') }}</label>
            <input id="part-draft-name" v-model="fields.name" data-testid="part-draft-name" type="text" autocomplete="off"
              aria-describedby="part-draft-name-detail" :aria-invalid="Boolean(fieldError('name'))" @input="clearLocalError('name')" />
            <div id="part-draft-name-detail" class="gpcs-field-help">
              <p v-if="fieldError('name')" class="gpcs-field-error">{{ fieldError('name') }}</p>
              <span v-else>{{ $t('assistant.partEntry.nameHelp') }}</span>
            </div>
          </div>
          <div class="gpcs-field">
            <label for="part-draft-functionality">{{ $t('assistant.partEntry.fields.functionality') }}</label>
            <select id="part-draft-functionality" v-model="fields.functionality" data-testid="part-draft-functionality"
              :aria-describedby="fieldError('functionality') ? 'part-draft-functionality-detail' : undefined"
              :aria-invalid="Boolean(fieldError('functionality'))" @change="clearLocalError('functionality')">
              <option disabled value="">{{ $t('assistant.partEntry.chooseFunctionality') }}</option>
              <option v-for="(label, value) in functionalityLabels" :key="value" :value="value">{{ $t('part.functionalities.' + label) }}</option>
            </select>
            <p v-if="fieldError('functionality')" id="part-draft-functionality-detail" class="gpcs-field-error">{{ fieldError('functionality') }}</p>
          </div>
          <div class="gpcs-field">
            <label for="part-draft-note">{{ $t('assistant.partEntry.fields.note') }}</label>
            <textarea id="part-draft-note" v-model="fields.note" data-testid="part-draft-note" rows="3" style="resize: none"
              :aria-describedby="fieldError('note') ? 'part-draft-note-detail' : undefined" :aria-invalid="Boolean(fieldError('note'))" @input="clearLocalError('note')" />
            <p v-if="fieldError('note')" id="part-draft-note-detail" class="gpcs-field-error">{{ fieldError('note') }}</p>
          </div>
        </fieldset>
        <div class="research-assistant__upload-actions">
          <button v-if="draft" data-testid="part-draft-save" class="gpcs-button" type="submit" :disabled="Boolean(state.busy) || locked || replacing || !modified">{{ $t('assistant.experimentDraft.save') }}</button>
          <button v-else data-testid="part-draft-preflight" class="gpcs-button gpcs-button--primary" type="submit" :disabled="Boolean(state.busy)">{{ $t('assistant.partEntry.preflight') }}</button>
          <button v-if="modified && state.error === 'version_conflict'" class="gpcs-button gpcs-button--quiet" type="button" @click="setFields(draft.fields)">{{ $t('assistant.methodEntry.restoreVersion') }}</button>
        </div>
      </form>
      <dl v-else-if="draft" class="research-assistant__draft-meta">
        <template v-for="field in fieldNames" :key="field">
          <dt>{{ $t('assistant.partEntry.fields.' + field) }}</dt><dd>{{ (field === 'functionality' ? functionalityText(draft.fields[field]) : draft.fields[field]) || '—' }}</dd>
        </template>
      </dl>
      <div v-if="receipt" role="status">
        <p>{{ $t('assistant.partEntry.receiptStatus.' + receipt.status) }}</p>
        <p v-if="receipt.objectId">{{ $t('assistant.partEntry.objectId', { id: receipt.objectId }) }}</p>
      </div>
      <details v-if="previousReports.length" class="research-assistant__draft-changes" data-testid="part-draft-previous-reports">
        <summary>{{ $t('assistant.experimentDraft.previousReports') }}</summary>
        <ul class="research-assistant__draft-list">
          <li v-for="previous in previousReports" :key="previous.requestId">
            {{ $t('assistant.partEntry.receiptStatus.' + previous.status) }}
            <a :href="previous.reportUrl" target="_blank" rel="noopener noreferrer">{{ $t('assistant.upload.report') }}</a>
          </li>
        </ul>
      </details>
      <p v-if="modified">{{ $t('assistant.partEntry.unsaved') }}</p>
      <div class="research-assistant__upload-actions">
        <button v-if="draft && (draft.status === 'ready' || (draft.status === 'confirmed' && !receipt))" data-testid="part-draft-confirm"
          class="gpcs-button gpcs-button--primary" type="button" :disabled="!state.canConfirm || modified || replacing"
          @click="emit('confirm', draft.version)">{{ $t(draft.status === 'confirmed' ? 'assistant.methodEntry.continue' : 'assistant.methodEntry.confirm', { version: draft.version }) }}</button>
        <a v-if="receipt?.reportUrl" data-testid="part-draft-report" class="gpcs-button" :href="receipt.reportUrl" target="_blank" rel="noopener noreferrer">{{ $t('assistant.upload.report') }}</a>
        <RouterLink v-if="detailRoute" data-testid="part-draft-detail" class="gpcs-button" :to="detailRoute">{{ $t('assistant.partEntry.detail') }}</RouterLink>
        <button v-if="state.draftId && (locked || !draft || (draft.status === 'confirmed' && !receipt))" data-testid="part-draft-recover" class="gpcs-button gpcs-button--quiet" type="button" :disabled="Boolean(state.busy)" @click="emit('recover')">{{ $t('assistant.experimentDraft.recover') }}</button>
        <button v-else-if="state.canRecheck" data-testid="part-draft-recover" class="gpcs-button gpcs-button--quiet" type="button" :disabled="modified || replacing" @click="emit('recheck', draft.version)">{{ $t(partDraftNeedsPreflight(draft) ? 'assistant.experimentDraft.recheck' : 'assistant.upload.refresh') }}</button>
        <button v-if="state.canReplace && !replacing" class="gpcs-button gpcs-button--quiet" type="button" @click="modified ? replacing = true : emit('new')">{{ $t('assistant.experimentDraft.startNew') }}</button>
      </div>
      <div v-if="replacing">
        <p>{{ $t('assistant.experimentDraft.discardEdits') }}</p>
        <div class="research-assistant__upload-actions">
          <button class="gpcs-button" type="button" @click="replacing = false">{{ $t('assistant.experimentDraft.keepEditing') }}</button>
          <button class="gpcs-button gpcs-button--quiet" type="button" @click="emit('new'); replacing = false">{{ $t('assistant.experimentDraft.discard') }}</button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.assistant-part-entry__fields {
  display: grid;
  gap: 12px;
  width: 100%;
  min-inline-size: 0;
  margin: 0;
  padding: 0;
  border: 0;
}
</style>
