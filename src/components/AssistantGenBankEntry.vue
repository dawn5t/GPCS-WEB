<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { genBankDraftNeedsPreflight } from '../utils/assistantGenBankDraft.js'
import { contextTypeOptions } from '../utils/contextTypeOptions.js'
import SingleFileInput from './SingleFileInput.vue'

const props = defineProps({ type: { type: String, required: true }, state: Object, targetLabel: String, contextKey: String })
const emit = defineEmits(['create', 'edit', 'confirm', 'recover', 'recheck', 'new'])
const { t, te } = useI18n()
const isPart = props.type === 'part'
const localeKey = `assistant.${props.type}Entry.`
const fieldNames = isPart ? ['name', 'functionality', 'note'] : ['name', 'host', 'contextType']
const selectField = isPart ? 'functionality' : 'contextType'
const selectLabels = isPart
  ? { promoter: 'part.functionalities.Promoter', RBS: 'part.functionalities.Ribosome binding site', CDS: 'part.functionalities.Coding sequence', terminator: 'part.functionalities.Terminator' }
  : Object.fromEntries(contextTypeOptions().map(type => [type, 'context.types.' + type]))
const fields = reactive(Object.fromEntries(fieldNames.map(field => [field, ''])))
const fieldId = field => `${props.type}-draft-${field}`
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
const detailRoute = computed(() => receipt.value?.objectId ? { name: props.type, params: { ID: String(receipt.value.objectId) }, query: props.contextKey ? { context: props.contextKey } : {} } : null)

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
  if (localErrors.value.includes(field) || props.state.invalidFields.includes(field)) return t(localeKey + 'validation.' + field)
  return draft.value?.issues.find(issue => issue.location === field)?.detail ?? ''
}

function errorText(code) {
  const key = localeKey + 'errors.' + code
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
  form.value?.querySelector(`#${fieldId(field)}`)?.focus()
}

function submit() {
  if (!editable.value || props.state.busy || locked.value || replacing.value || (draft.value && !modified.value)) return
  const invalid = []
  if (!draft.value && !/\.gbk?$/i.test(file.value?.name ?? '')) invalid.push('file')
  if (!fields.name.trim()) invalid.push('name')
  if (!isPart && !fields.host.trim()) invalid.push('host')
  if (!Object.hasOwn(selectLabels, fields[selectField])) invalid.push(selectField)
  localErrors.value = invalid
  if (invalid.length) { focusInvalid(invalid[0]); return }
  if (draft.value) emit('edit', draft.value.version, fields)
  else emit('create', file.value, fields)
}

function fieldText(field) {
  const value = draft.value.fields[field]
  return field === selectField && Object.hasOwn(selectLabels, value) ? t(selectLabels[value]) : value
}
</script>

<template>
  <section class="research-assistant__upload" :aria-labelledby="fieldId('title')">
    <h3 :id="fieldId('title')">{{ $t(localeKey + 'title') }}</h3>
    <p v-if="target" class="research-assistant__meta">{{ $t('assistant.upload.target', { name: target }) }}</p>
    <div role="status">
      <p v-if="state.busy">{{ $t(localeKey + 'busy.' + state.busy) }}</p>
      <p v-if="state.error">{{ errorText(state.error) }}</p>
    </div>
    <div class="research-assistant__draft">
      <template v-if="draft">
        <dl class="research-assistant__draft-meta">
          <dt>{{ $t('assistant.experimentDraft.version') }}</dt><dd :data-testid="fieldId('version')">{{ draft.version }}</dd>
          <dt>{{ $t('assistant.experimentDraft.sourceFile') }}</dt><dd>{{ draft.source.fileName }}</dd>
          <dt>{{ $t(localeKey + 'fileSize') }}</dt><dd>{{ $t(localeKey + 'bytes', { size: draft.source.size }) }}</dd>
          <dt>SHA-256</dt><dd :data-testid="fieldId('sha256')"><code>{{ draft.source.sha256 }}</code></dd>
        </dl>
        <p v-if="matchedLabel && fields.name === matchedLabel" :data-testid="fieldId('match')">{{ $t('assistant.partEntry.labelMatched', { name: matchedLabel }) }}</p>
        <p :data-testid="fieldId('status')" role="status">{{ $t(localeKey + 'status.' + draft.status) }}</p>
        <div v-if="draft.issues.length">
          <h4>{{ $t('assistant.experimentDraft.issues') }}</h4>
          <ul class="research-assistant__draft-list">
            <li v-for="(issue, index) in draft.issues" :key="index">{{ issue.detail }}</li>
          </ul>
        </div>
      </template>
      <form v-if="editable" ref="form" novalidate @submit.prevent="submit" @keydown.enter="event => { if (event.isComposing) event.preventDefault() }">
        <fieldset :disabled="Boolean(state.busy) || locked || replacing" class="assistant-genbank-entry__fields">
          <div v-if="!draft" class="gpcs-field" :aria-describedby="fieldError('file') ? fieldId('file-detail') : undefined">
            <label :for="fieldId('file')">{{ $t(localeKey + 'file') }}</label>
            <SingleFileInput :id="fieldId('file')" :data-testid="fieldId('file')" accept=".gb,.gbk" :filename="file?.name" :disabled="Boolean(state.busy) || locked" @change="changeFile" />
            <p v-if="fieldError('file')" :id="fieldId('file-detail')" class="gpcs-field-error">{{ fieldError('file') }}</p>
          </div>
          <div v-for="field in fieldNames" :key="field" class="gpcs-field">
            <label :for="fieldId(field)">{{ $t(localeKey + 'fields.' + field) }}</label>
            <select v-if="field === selectField" :id="fieldId(field)" v-model="fields[field]" :data-testid="fieldId(field)"
              :aria-describedby="fieldId(field + '-detail')" :aria-invalid="Boolean(fieldError(field))" @change="clearLocalError(field)">
              <option disabled value="">{{ $t(localeKey + 'chooseType') }}</option>
              <option v-for="(label, value) in selectLabels" :key="value" :value="value">{{ $t(label) }}</option>
            </select>
            <textarea v-else-if="field === 'note'" :id="fieldId(field)" v-model="fields[field]" :data-testid="fieldId(field)" rows="3" style="resize: none"
              :aria-describedby="fieldId(field + '-detail')" :aria-invalid="Boolean(fieldError(field))" @input="clearLocalError(field)" />
            <input v-else :id="fieldId(field)" v-model="fields[field]" :data-testid="fieldId(field)" type="text" autocomplete="off"
              :aria-describedby="fieldId(field + '-detail')" :aria-invalid="Boolean(fieldError(field))" @input="clearLocalError(field)" />
            <div :id="fieldId(field + '-detail')" class="gpcs-field-help">
              <p v-if="fieldError(field)" class="gpcs-field-error">{{ fieldError(field) }}</p>
              <span v-else-if="isPart && field === 'name'">{{ $t(localeKey + 'nameHelp') }}</span>
            </div>
          </div>
        </fieldset>
        <div class="research-assistant__upload-actions">
          <button v-if="draft" :data-testid="fieldId('save')" class="gpcs-button" type="submit" :disabled="Boolean(state.busy) || locked || replacing || !modified">{{ $t('assistant.experimentDraft.save') }}</button>
          <button v-else :data-testid="fieldId('preflight')" class="gpcs-button gpcs-button--primary" type="submit" :disabled="Boolean(state.busy)">{{ $t(localeKey + 'preflight') }}</button>
          <button v-if="modified && state.error === 'version_conflict'" class="gpcs-button gpcs-button--quiet" type="button" @click="setFields(draft.fields)">{{ $t('assistant.methodEntry.restoreVersion') }}</button>
        </div>
      </form>
      <dl v-else-if="draft" class="research-assistant__draft-meta">
        <template v-for="field in fieldNames" :key="field">
          <dt>{{ $t(localeKey + 'fields.' + field) }}</dt><dd>{{ fieldText(field) || '—' }}</dd>
        </template>
      </dl>
      <div v-if="receipt" role="status">
        <p v-if="!isPart && receipt.objectId" class="research-assistant__meta">{{ $t(localeKey + 'readbackScope') }}</p>
        <p>{{ $t(localeKey + 'receiptStatus.' + receipt.status) }}</p>
        <p v-if="receipt.objectId">{{ $t(localeKey + 'objectId', { id: receipt.objectId }) }}</p>
      </div>
      <details v-if="previousReports.length" class="research-assistant__draft-changes" :data-testid="fieldId('previous-reports')">
        <summary>{{ $t('assistant.experimentDraft.previousReports') }}</summary>
        <ul class="research-assistant__draft-list">
          <li v-for="previous in previousReports" :key="previous.requestId">
            {{ $t(localeKey + 'receiptStatus.' + previous.status) }}
            <a :href="previous.reportUrl" target="_blank" rel="noopener noreferrer">{{ $t('assistant.upload.report') }}</a>
          </li>
        </ul>
      </details>
      <p v-if="modified">{{ $t(localeKey + 'unsaved') }}</p>
      <div class="research-assistant__upload-actions">
        <button v-if="draft && (draft.status === 'ready' || (draft.status === 'confirmed' && !receipt))" :data-testid="fieldId('confirm')"
          class="gpcs-button gpcs-button--primary" type="button" :disabled="!state.canConfirm || modified || replacing"
          @click="emit('confirm', draft.version)">{{ $t(draft.status === 'confirmed' ? 'assistant.methodEntry.continue' : 'assistant.methodEntry.confirm', { version: draft.version }) }}</button>
        <a v-if="receipt?.reportUrl" :data-testid="fieldId('report')" class="gpcs-button" :href="receipt.reportUrl" target="_blank" rel="noopener noreferrer">{{ $t('assistant.upload.report') }}</a>
        <RouterLink v-if="detailRoute" :data-testid="fieldId('detail')" class="gpcs-button" :to="detailRoute">{{ $t(localeKey + 'detail') }}</RouterLink>
        <button v-if="state.draftId && (locked || !draft || (draft.status === 'confirmed' && !receipt))" :data-testid="fieldId('recover')" class="gpcs-button gpcs-button--quiet" type="button" :disabled="Boolean(state.busy)" @click="emit('recover')">{{ $t('assistant.experimentDraft.recover') }}</button>
        <button v-else-if="state.canRecheck" :data-testid="fieldId('recover')" class="gpcs-button gpcs-button--quiet" type="button" :disabled="modified || replacing" @click="emit('recheck', draft.version)">{{ $t(genBankDraftNeedsPreflight(draft) ? 'assistant.experimentDraft.recheck' : 'assistant.upload.refresh') }}</button>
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
.assistant-genbank-entry__fields {
  display: grid;
  gap: 12px;
  width: 100%;
  min-inline-size: 0;
  margin: 0;
  padding: 0;
  border: 0;
}
</style>
