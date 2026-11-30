<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue'

const props = defineProps({ state: Object, busy: Boolean, confirmBlocked: Boolean })
const emit = defineEmits(['edit', 'suggest', 'confirm', 'recover', 'recheck', 'new'])
const fields = ['author', 'date', 'methodId']
const fieldInput = field => `experiment-draft-${field === 'methodId' ? 'method-id' : field}`
const draft = computed(() => props.state.draft)
const values = reactive({ author: '', date: '', methodId: '' })
const errors = ref({})
const instruction = ref('')
const replacing = ref(false)
const form = ref(null)
const editable = computed(() => draft.value?.status !== 'confirmed')
const requiresRead = computed(() => ['confirm_unknown', 'status_unavailable'].includes(props.state.error))
const dirty = computed(() => fields.some(field => values[field] !== fieldText(draft.value?.fields[field])))
const canConfirm = computed(() => props.state.canConfirm && !props.busy && !props.confirmBlocked && !dirty.value && !replacing.value)
const needsRecheck = computed(() => draft.value.status === 'needs_review' ||
  ['processing', 'blocked', 'uncertain', 'awaiting_readback', 'mismatch'].includes(draft.value.receipt?.status))
const previousReports = computed(() => draft.value.previousReceipts.filter(receipt => receipt.reportUrl))

function fieldText(value) { return value == null ? '' : String(value) }
function fieldSource(field) { return draft.value.changes.findLast(change => change.field === field)?.source ?? 'default' }
function issueFor(field) { return draft.value.issues.find(issue => issue.location === field) }
function fieldError(field) {
  return errors.value[field] || (props.state.invalidFields.includes(field) ? field : '')
}

watch(draft, (current, previous) => {
  if (!current) return;
  const preserveEdits = previous?.draftId === current.draftId && current.status !== 'confirmed' &&
    (props.state.error === 'version_conflict' || previous.version === current.version);
  for (const field of fields) {
    if (!preserveEdits || values[field] === fieldText(previous.fields[field])) values[field] = fieldText(current.fields[field]);
  }
  errors.value = {};
}, { immediate: true })

watch(() => props.state.invalidFields, invalid => {
  if (invalid.length) nextTick(() => form.value?.querySelector(`#${fieldInput(invalid[0])}`)?.focus());
})

function editField(field) {
  errors.value[field] = null;
}

function save() {
  if (props.busy || requiresRead.value || !editable.value || !dirty.value) return;
  const changes = {};
  const invalid = {};
  for (const field of fields) {
    if (values[field] === fieldText(draft.value.fields[field])) continue;
    const value = values[field].trim();
    if (field === 'author' && !value) invalid[field] = field;
    if (field === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) invalid[field] = field;
    if (field === 'methodId' && (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)))) invalid[field] = field;
    changes[field] = field === 'methodId' ? Number(value) : value;
  }
  errors.value = invalid;
  const firstError = Object.keys(invalid)[0];
  if (firstError) { form.value?.querySelector(`#${fieldInput(firstError)}`)?.focus(); return; }
  for (const field of Object.keys(changes)) values[field] = fieldText(changes[field]);
  emit('edit', draft.value.version, changes);
}

function suggest() {
  if (!props.busy && !requiresRead.value && editable.value && !dirty.value && instruction.value.trim()) {
    emit('suggest', draft.value.version, instruction.value);
  }
}
</script>

<template>
  <div class="research-assistant__draft" :aria-busy="busy">
    <dl class="research-assistant__draft-meta">
      <dt>{{ $t('assistant.experimentDraft.experiment') }}</dt><dd>{{ draft.experimentName }}</dd>
      <dt>{{ $t('assistant.experimentDraft.sourceFile') }}</dt><dd>{{ draft.sourceName }}</dd>
      <dt>{{ $t('assistant.experimentDraft.version') }}</dt><dd data-testid="experiment-draft-version">{{ draft.version }}</dd>
    </dl>
    <p data-testid="experiment-draft-status" role="status">{{ $t('assistant.experimentDraft.status.' + draft.status) }}</p>
    <div v-if="draft.issues.length">
      <h5>{{ $t('assistant.experimentDraft.issues') }}</h5>
      <ul class="research-assistant__draft-list">
        <li v-for="(issue, index) in draft.issues" :key="index">
          <strong>{{ fields.includes(issue.location) ? $t('assistant.experimentDraft.fields.' + issue.location) : issue.location }}</strong> {{ issue.detail }}
        </li>
      </ul>
    </div>
    <form ref="form" novalidate @submit.prevent="save" @keydown.enter="event => { if (event.isComposing) event.preventDefault() }">
      <div v-for="field in fields" :key="field" class="research-assistant__draft-field">
        <label :for="fieldInput(field)">{{ $t('assistant.experimentDraft.fields.' + field) }}</label>
        <input :id="fieldInput(field)" v-model="values[field]" :data-testid="fieldInput(field)" type="text" autocomplete="off"
          :inputmode="field === 'methodId' ? 'numeric' : undefined" :readonly="!editable" :disabled="busy || requiresRead || replacing"
          :aria-invalid="Boolean(fieldError(field) || issueFor(field))" :aria-describedby="fieldInput(field) + '-detail'" @input="editField(field)" />
        <div :id="fieldInput(field) + '-detail'" class="research-assistant__meta">
          <span v-if="field === 'methodId' && draft.fields.methodName">{{ draft.fields.methodName }}. </span>
          <span>{{ $t('assistant.experimentDraft.source.' + fieldSource(field)) }}</span>
          <span v-if="field === 'date' && editable"> (YYYY-MM-DD)</span>
          <p v-if="fieldError(field)" role="alert">{{ $t('assistant.experimentDraft.validation.' + fieldError(field)) }}</p>
          <p v-else-if="issueFor(field)">{{ issueFor(field).detail }}</p>
        </div>
      </div>
      <button v-if="editable" data-testid="experiment-draft-save" class="gpcs-button" type="submit" :disabled="busy || requiresRead || !dirty || replacing">{{ $t('assistant.experimentDraft.save') }}</button>
    </form>
    <details v-if="draft.changes.length" class="research-assistant__draft-changes" open>
      <summary>{{ $t('assistant.experimentDraft.changes') }}</summary>
      <ul class="research-assistant__draft-list">
        <li v-for="(change, index) in draft.changes" :key="index">
          <strong>{{ $t('assistant.experimentDraft.fields.' + change.field) }}</strong>
          {{ $t('assistant.experimentDraft.change', { before: fieldText(change.before) || '—', after: fieldText(change.after) || '—' }) }}
          <span class="research-assistant__meta">{{ $t('assistant.experimentDraft.source.' + change.source) }}</span>
        </li>
      </ul>
    </details>
    <form v-if="editable" class="research-assistant__draft-suggestion" novalidate @submit.prevent="suggest">
      <label for="experiment-draft-instruction">{{ $t('assistant.experimentDraft.instruction') }}</label>
      <textarea id="experiment-draft-instruction" v-model="instruction" data-testid="experiment-draft-instruction" rows="3"
        style="resize: none" :placeholder="$t('assistant.experimentDraft.instructionExample')" :disabled="busy || requiresRead || replacing" />
      <button data-testid="experiment-draft-suggest" class="gpcs-button" type="submit" :disabled="busy || requiresRead || dirty || !instruction.trim() || replacing">{{ $t('assistant.experimentDraft.suggest') }}</button>
    </form>
    <p v-if="draft.clarification" role="status">{{ draft.clarification }}</p>
    <slot name="references" :disabled="busy || confirmBlocked || requiresRead || dirty || replacing" />
    <div v-if="draft.receipt" role="status">
      <p>{{ $t('assistant.upload.status.' + draft.receipt.status) }}</p>
      <p v-if="draft.receipt.experimentId">{{ $t('assistant.upload.experimentId', { id: draft.receipt.experimentId }) }}</p>
    </div>
    <details v-if="previousReports.length" class="research-assistant__draft-changes">
      <summary>{{ $t('assistant.experimentDraft.previousReports') }}</summary>
      <ul class="research-assistant__draft-list">
        <li v-for="receipt in previousReports" :key="receipt.requestId">
          {{ $t('assistant.upload.status.' + receipt.status) }}
          <a :href="receipt.reportUrl" target="_blank" rel="noopener noreferrer">{{ $t('assistant.upload.report') }}</a>
        </li>
      </ul>
    </details>
    <p v-if="dirty && editable">{{ $t('assistant.experimentDraft.unsaved') }}</p>
    <div class="research-assistant__upload-actions">
      <button v-if="draft.status === 'ready' || (draft.status === 'confirmed' && !draft.receipt)" data-testid="experiment-draft-confirm"
        class="gpcs-button gpcs-button--primary" type="button" :disabled="!canConfirm" @click="emit('confirm', draft.version)">{{ $t(draft.status === 'confirmed' ? 'assistant.experimentDraft.continue' : 'assistant.experimentDraft.confirm', { version: draft.version }) }}</button>
      <a v-if="draft.receipt?.reportUrl" data-testid="experiment-draft-report" class="gpcs-button" :href="draft.receipt.reportUrl" target="_blank" rel="noopener noreferrer">{{ $t('assistant.upload.report') }}</a>
      <button v-if="requiresRead || props.state.error || (draft.status === 'confirmed' && !draft.receipt)" data-testid="experiment-draft-recover" class="gpcs-button gpcs-button--quiet" type="button" :disabled="busy || replacing" @click="emit('recover')">{{ $t('assistant.experimentDraft.recover') }}</button>
      <button v-else-if="needsRecheck" data-testid="experiment-draft-recover" class="gpcs-button gpcs-button--quiet" type="button" :disabled="busy || replacing" @click="emit('recheck', draft.version)">{{ $t(draft.status === 'needs_review' || draft.receipt?.status === 'blocked' ? 'assistant.experimentDraft.recheck' : 'assistant.upload.refresh') }}</button>
      <button v-if="state.canReplace && !replacing" class="gpcs-button gpcs-button--quiet" type="button" :disabled="busy" @click="dirty ? replacing = true : emit('new')">{{ $t('assistant.experimentDraft.startNew') }}</button>
    </div>
    <div v-if="replacing">
      <p>{{ $t('assistant.experimentDraft.discardEdits') }}</p>
      <div class="research-assistant__upload-actions">
        <button class="gpcs-button" type="button" @click="replacing = false">{{ $t('assistant.experimentDraft.keepEditing') }}</button>
        <button class="gpcs-button gpcs-button--quiet" type="button" @click="emit('new'); replacing = false">{{ $t('assistant.experimentDraft.discard') }}</button>
      </div>
    </div>
  </div>
</template>
