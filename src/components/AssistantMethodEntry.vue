<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { methodDraftNeedsPreflight } from '../utils/assistantMethodDraft.js'
import OperationEdit from './OperationEdit.vue'

const props = defineProps({ state: Object, targetLabel: String, contextKey: String })
const emit = defineEmits(['create', 'edit', 'confirm', 'recover', 'recheck', 'new'])
const { t, te } = useI18n()
const metadata = ['name', 'author', 'date']
const fields = reactive({ name: '', author: '', date: '', operations: [] })
const localErrors = ref([])
const form = ref(null)
const replacing = ref(false)
const draft = computed(() => props.state.draft)
const panelTarget = computed(() => draft.value?.targetLabel || props.targetLabel)
const locked = computed(() => ['confirm_unknown', 'status_unavailable'].includes(props.state.error))
const editing = computed(() => draft.value?.status !== 'confirmed')
const canCreate = computed(() => !props.state.draftId || props.state.canRetryCreate)
const modified = computed(() => !!draft.value && (metadata.some(field => fields[field] !== draft.value.fields[field]) || !sameSteps(fields.operations, draft.value.fields.operations)))
const editable = computed(() => editing.value && (draft.value || canCreate.value))
const receipt = computed(() => draft.value?.receipt)
const previousReports = computed(() => draft.value?.previousReceipts.filter(receipt => receipt.reportUrl) ?? [])
const receiptRoute = computed(() => receipt.value?.objectId ? { name: 'method', params: { ID: String(receipt.value.objectId) }, query: props.contextKey ? { context: props.contextKey } : {} } : null)

function sameSteps(left, right) {
  return left.length === right.length && left.every((step, index) => step.name === right[index].name && step.description === right[index].description)
}

function setFields(current, previous) {
  for (const field of metadata) {
    if (!previous || fields[field] === previous[field]) fields[field] = current?.[field] ?? ''
  }
  if (!previous || sameSteps(fields.operations, previous.operations)) {
    // OperationEdit owns and edits its own step objects.
    fields.operations = current?.operations.map(({ name, description }) => ({ name, description })) ?? []
  }
}

watch(draft, (current, previous) => {
  if (!current && !previous) return
  const preserveEdits = current?.draftId === previous?.draftId && current?.status !== 'confirmed' && props.state.error === 'version_conflict'
  setFields(current?.fields, preserveEdits ? previous.fields : null)
  replacing.value = false
  localErrors.value = []
}, { immediate: true })

watch(() => props.state.invalidFields, invalid => {
  if (invalid.length) focusInvalid(invalid[0])
})

function errorFor(field) {
  if (localErrors.value.includes(field) || props.state.invalidFields.includes(field)) return t('assistant.methodEntry.validation.' + field)
  return draft.value?.issues.find(issue => issue.location === field ||
    (field === 'operations' && (issue.location.startsWith('operations[') || issue.location.startsWith('operations.'))))?.detail ?? ''
}

function errorText(code) {
  const key = 'assistant.methodEntry.errors.' + code
  if (te(key)) return t(key)
  const common = 'assistant.experimentDraft.errors.' + code
  return te(common) ? t(common) : t('assistant.upload.errors.' + code)
}

async function focusInvalid(field) {
  await nextTick()
  const selector = field === 'operations' ? '[data-testid="method-draft-operations"] input' : `#method-draft-${field}`
  form.value?.querySelector(selector)?.focus()
}

function submit() {
  if (!editable.value || props.state.busy || locked.value || replacing.value || (draft.value && !modified.value)) return
  const invalid = metadata.filter(field => !fields[field].trim())
  if (fields.date.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(fields.date.trim())) invalid.push('date')
  if (!fields.operations.length || fields.operations.some(step => !step.name.trim() || !step.description.trim())) invalid.push('operations')
  localErrors.value = invalid
  if (invalid.length) { focusInvalid(invalid[0]); return }
  if (draft.value) emit('edit', draft.value.version, fields)
  else emit('create', fields)
}
</script>

<template>
  <section class="research-assistant__upload" aria-labelledby="assistant-method-title">
    <h3 id="assistant-method-title">{{ $t('assistant.methodEntry.title') }}</h3>
    <p v-if="panelTarget" class="research-assistant__meta">{{ $t('assistant.upload.target', { name: panelTarget }) }}</p>
    <div role="status">
      <p v-if="state.busy">{{ $t('assistant.methodEntry.busy.' + state.busy) }}</p>
      <p v-if="state.error">{{ errorText(state.error) }}</p>
    </div>
    <div class="research-assistant__draft">
      <template v-if="draft">
        <dl class="research-assistant__draft-meta">
          <dt>{{ $t('assistant.experimentDraft.version') }}</dt><dd data-testid="method-draft-version">{{ draft.version }}</dd>
        </dl>
        <p data-testid="method-draft-status" role="status">{{ $t('assistant.experimentDraft.status.' + draft.status) }}</p>
        <div v-if="draft.issues.length">
          <h4>{{ $t('assistant.experimentDraft.issues') }}</h4>
          <ul class="research-assistant__draft-list">
            <li v-for="(issue, index) in draft.issues" :key="index">{{ issue.detail }}</li>
          </ul>
        </div>
      </template>
      <form v-if="editable" ref="form" novalidate @submit.prevent="submit" @keydown.enter="event => { if (event.isComposing) event.preventDefault() }">
        <fieldset :disabled="Boolean(state.busy) || locked || replacing" class="assistant-method-entry__fields">
          <div v-for="field in metadata" :key="field" class="gpcs-field">
            <label :for="'method-draft-' + field">{{ $t('assistant.methodEntry.fields.' + field) }}</label>
            <input :id="'method-draft-' + field" v-model="fields[field]" :data-testid="'method-draft-' + field" type="text" autocomplete="off"
              :aria-describedby="'method-draft-' + field + '-detail'" :aria-invalid="Boolean(errorFor(field))" @input="localErrors = localErrors.filter(invalid => invalid !== field)" />
            <div :id="'method-draft-' + field + '-detail'" class="gpcs-field-help">
              <p v-if="errorFor(field)" class="gpcs-field-error">{{ errorFor(field) }}</p>
              <span v-else-if="field === 'date'">YYYY-MM-DD</span>
            </div>
          </div>
          <div data-testid="method-draft-operations" class="gpcs-field">
            <strong>{{ $t('assistant.methodEntry.fields.operations') }}</strong>
            <OperationEdit v-model:step-list="fields.operations" :validation-error="errorFor('operations')" validation-error-id="method-draft-operations-error"
              @update:step-list="localErrors = localErrors.filter(invalid => invalid !== 'operations')" />
            <p v-if="errorFor('operations')" id="method-draft-operations-error" class="gpcs-field-error">{{ errorFor('operations') }}</p>
          </div>
        </fieldset>
        <div class="research-assistant__upload-actions">
          <button v-if="draft" data-testid="method-draft-save" class="gpcs-button" type="submit" :disabled="Boolean(state.busy) || locked || replacing || !modified">{{ $t('assistant.experimentDraft.save') }}</button>
          <button v-else data-testid="method-draft-preflight" class="gpcs-button gpcs-button--primary" type="submit" :disabled="Boolean(state.busy)">{{ $t('assistant.methodEntry.preflight') }}</button>
          <button v-if="modified && state.error === 'version_conflict'" class="gpcs-button gpcs-button--quiet" type="button" @click="setFields(draft.fields)">{{ $t('assistant.methodEntry.restoreVersion') }}</button>
        </div>
      </form>
      <template v-else-if="draft">
        <dl class="research-assistant__draft-meta">
          <template v-for="field in metadata" :key="field">
            <dt>{{ $t('assistant.methodEntry.fields.' + field) }}</dt><dd>{{ draft.fields[field] }}</dd>
          </template>
        </dl>
        <ol class="research-assistant__draft-list" :aria-label="$t('assistant.methodEntry.fields.operations')">
          <li v-for="(step, index) in draft.fields.operations" :key="index"><strong>{{ step.name }}</strong><p>{{ step.description }}</p></li>
        </ol>
      </template>
      <div v-if="receipt" role="status">
        <p>{{ $t('assistant.methodEntry.receiptStatus.' + receipt.status) }}</p>
        <p v-if="receipt.objectId">{{ $t('assistant.methodEntry.objectId', { id: receipt.objectId }) }}</p>
      </div>
      <details v-if="previousReports.length" class="research-assistant__draft-changes" data-testid="method-draft-previous-reports">
        <summary>{{ $t('assistant.experimentDraft.previousReports') }}</summary>
        <ul class="research-assistant__draft-list">
          <li v-for="previous in previousReports" :key="previous.requestId">
            {{ $t('assistant.methodEntry.receiptStatus.' + previous.status) }}
            <a :href="previous.reportUrl" target="_blank" rel="noopener noreferrer">{{ $t('assistant.upload.report') }}</a>
          </li>
        </ul>
      </details>
      <p v-if="modified">{{ $t('assistant.methodEntry.unsaved') }}</p>
      <div class="research-assistant__upload-actions">
        <button v-if="draft && (draft.status === 'ready' || (draft.status === 'confirmed' && !receipt))" data-testid="method-draft-confirm"
          class="gpcs-button gpcs-button--primary" type="button" :disabled="!state.canConfirm || modified || replacing"
          @click="emit('confirm', draft.version)">{{ $t(draft.status === 'confirmed' ? 'assistant.methodEntry.continue' : 'assistant.methodEntry.confirm', { version: draft.version }) }}</button>
        <a v-if="receipt?.reportUrl" data-testid="method-draft-report" class="gpcs-button" :href="receipt.reportUrl" target="_blank" rel="noopener noreferrer">{{ $t('assistant.upload.report') }}</a>
        <RouterLink v-if="receiptRoute" data-testid="method-draft-detail" class="gpcs-button" :to="receiptRoute">{{ $t('assistant.methodEntry.detail') }}</RouterLink>
        <button v-if="state.draftId && (locked || !draft || (draft.status === 'confirmed' && !receipt))" data-testid="method-draft-recover" class="gpcs-button gpcs-button--quiet" type="button" :disabled="Boolean(state.busy)" @click="emit('recover')">{{ $t('assistant.experimentDraft.recover') }}</button>
        <button v-else-if="state.canRecheck" data-testid="method-draft-recover" class="gpcs-button gpcs-button--quiet" type="button" :disabled="modified || replacing" @click="emit('recheck', draft.version)">{{ $t(methodDraftNeedsPreflight(draft) ? 'assistant.experimentDraft.recheck' : 'assistant.upload.refresh') }}</button>
        <button v-if="state.canReplace && !replacing" class="gpcs-button gpcs-button--quiet" type="button" @click="modified ? replacing = true : emit('new')">{{ $t('assistant.methodEntry.startNew') }}</button>
      </div>
      <div v-if="replacing">
        <p>{{ $t('assistant.methodEntry.discardEdits') }}</p>
        <div class="research-assistant__upload-actions">
          <button class="gpcs-button" type="button" @click="replacing = false">{{ $t('assistant.experimentDraft.keepEditing') }}</button>
          <button class="gpcs-button gpcs-button--quiet" type="button" @click="emit('new'); replacing = false">{{ $t('assistant.experimentDraft.discard') }}</button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.assistant-method-entry__fields {
  display: grid;
  gap: 12px;
  width: 100%;
  min-inline-size: 0;
  margin: 0;
  padding: 0;
  border: 0;
}
.assistant-method-entry__fields :deep(.list-operation) {
  margin: 0;
  padding-inline-start: 24px;
}
.assistant-method-entry__fields :deep(.input-step-description) {
  resize: none;
  min-height: 4rem;
}
</style>
