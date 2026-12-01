<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { batchFileTypes } from '../utils/assistantBatch.js'
import SingleFileInput from './SingleFileInput.vue'

const props = defineProps({ client: { type: Object, required: true }, state: { type: Object, required: true },
  limits: { type: Object, required: true }, targetLabel: String, active: Boolean })
const { t, te, locale } = useI18n()
const instruction = ref('')
const picker = ref(null)
let pickedFor = null

const files = computed(() => props.state.files)
const result = computed(() => props.state.result)
const status = computed(() => result.value?.status)
const working = computed(() => !!props.state.busy)
const received = computed(() => files.value.filter(file => file.status === 'received').length)
const allReceived = computed(() => received.value > 0 && received.value === files.value.length)
const fileNames = computed(() => new Map(result.value?.files.map(file => [file.fileId, file.name])))
const listItems = computed(() => !props.state.dirty || props.state.everConfirmed ? result.value?.items ?? [] : [])
const issues = computed(() => {
  if (props.state.dirty && !props.state.everConfirmed) return []
  const all = [...(result.value?.issues ?? []), ...listItems.value.flatMap(item => item.issues ?? [])]
  const unique = new Map(all.map(item => [JSON.stringify([item.location, item.code, item.detail]), item]))
  return [...unique.values()]
})
const counts = computed(() => {
  const items = new Map()
  for (const item of listItems.value) items.set(item.status, (items.get(item.status) ?? 0) + 1)
  return [...items]
})
const changed = computed(() => props.state.dirty || props.state.needsNote || instruction.value !== props.state.note)
const preview = computed(() => !changed.value && status.value === 'ready' ? result.value?.preview : null)
const rejected = computed(() => files.value.filter(file => file.status === 'invalid').length)
const noteAvailable = computed(() => props.state.canEdit && (files.value.length > 0 || !props.state.batchId))
const canReset = computed(() => ['partial', 'complete'].includes(status.value) ||
  ['denied', 'missing'].includes(props.state.issue?.code) || (status.value === 'collecting' && !files.value.length))
const translation = (group, key) => te(`assistant.batch.${group}.${key}`) ? t(`assistant.batch.${group}.${key}`) : t('assistant.batch.unknown')
const errorText = code => te('assistant.batch.errors.' + code) ? t('assistant.batch.errors.' + code) : t('assistant.batch.errors.status_unavailable')
const bytes = size => {
  const [unit, divisor] = size >= 1048576 ? ['mib', 1048576] : size >= 1024 ? ['kib', 1024] : ['bytes', 1]
  return t('assistant.batch.units.' + unit, { count: new Intl.NumberFormat(locale.value, { maximumFractionDigits: 2 }).format(size / divisor) })
}

watch(() => props.state.note, (value, previous) => {
  if (previous === undefined || instruction.value === previous) instruction.value = value
}, { immediate: true })
watch(() => props.state.batchId, id => { if (!id) instruction.value = '' })
watch(
  () => [props.active, status.value, working.value, props.state.issue],
  ([active, current, busy, issue], _, cleanup) => {
    if (!active || current !== 'running' || busy || issue) return
    const timer = setTimeout(() => props.client.refresh(), 2000)
    cleanup(() => clearTimeout(timer))
  },
  { immediate: true },
)

function selectFiles(event) {
  const chosen = Array.from(event.target.files)
  event.target.value = ''
  if (chosen.length) props.client.addFiles(chosen, instruction.value)
}
function pick(fileId, replace) {
  pickedFor = { fileId, replace }
  picker.value.click()
}
function applyPickedFile(event) {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file || !pickedFor) return
  const { fileId, replace } = pickedFor
  pickedFor = null
  if (replace) props.client.replaceFile(fileId, file, instruction.value)
  else props.client.retryFile(fileId, file)
}
</script>

<template>
  <section id="assistant-batch" class="research-assistant__upload research-assistant__draft assistant-batch" aria-labelledby="assistant-batch-title">
    <h3 id="assistant-batch-title">{{ $t('assistant.batch.title') }}</h3>
    <p v-if="result?.targetLabel || targetLabel" class="research-assistant__meta">{{ $t('assistant.batch.target', { name: result?.targetLabel || targetLabel }) }}</p>
    <div v-if="state.canEdit" class="assistant-batch__picker">
      <label for="assistant-batch-files">{{ $t(files.length ? 'assistant.batch.add' : 'assistant.batch.select') }}</label>
      <SingleFileInput id="assistant-batch-files" data-testid="assistant-batch-files" multiple :accept="batchFileTypes" :disabled="working"
        aria-describedby="assistant-batch-formats assistant-batch-limits" @change="selectFiles">
        <template v-if="files.length" #status>
          <span data-testid="assistant-batch-progress">{{ $t('assistant.batch.progress', { received, total: files.length }) }}</span>
        </template>
      </SingleFileInput>
      <div class="research-assistant__meta">
        <div id="assistant-batch-formats">{{ $t('assistant.batch.formats') }}</div>
        <div id="assistant-batch-limits">{{ $t('assistant.batch.limits', { count: limits.maxFiles, each: bytes(limits.maxFileBytes), total: bytes(limits.maxTotalBytes) }) }}</div>
      </div>
      <input ref="picker" type="file" :accept="batchFileTypes" data-testid="assistant-batch-pick-file" hidden @change="applyPickedFile">
    </div>
    <div role="status" aria-live="polite">
      <p v-if="files.length && !state.canEdit" data-testid="assistant-batch-progress">{{ $t('assistant.batch.progress', { received, total: files.length }) }}</p>
      <p v-if="working">{{ translation('busy', state.busy) }}</p>
      <p v-else-if="state.needsNote">{{ $t('assistant.batch.noteAgain') }}</p>
      <p v-else-if="rejected">{{ $t('assistant.batch.invalidFiles', { count: rejected }) }}</p>
      <p v-else-if="changed && allReceived && (state.dirty || status === 'ready')">{{ $t('assistant.batch.needsPrepare') }}</p>
      <p v-else-if="status" data-testid="assistant-batch-status">{{ translation('status', status) }}</p>
    </div>
    <p v-if="state.issue" role="alert" data-testid="assistant-batch-error">
      <strong v-if="state.issue.name">{{ state.issue.name }}</strong>
      {{ errorText(state.issue.code) }}
    </p>
    <details v-if="files.length" :open="!listItems.length || !allReceived" class="assistant-batch__details">
      <summary>{{ $t('assistant.batch.originals') }}</summary>
      <ul class="assistant-batch__list">
        <li v-for="file in files" :key="file.fileId">
          <strong>{{ file.name }}</strong>
          <div class="research-assistant__meta">{{ translation('fileStatus', file.status) }} ({{ bytes(file.size) }})</div>
          <p v-if="file.failure">{{ errorText(file.failure) }}</p>
          <div v-if="state.canEdit" class="research-assistant__upload-actions">
            <button v-if="file.status === 'failed' || file.status === 'pending'" class="gpcs-button" type="button" :disabled="working"
              :aria-label="$t('assistant.batch.fileAction', { action: $t('assistant.batch.retry'), name: file.name })"
              @click="client.retryFile(file.fileId)">{{ $t('assistant.batch.retry') }}</button>
            <button v-if="file.status === 'reselect'" class="gpcs-button" type="button" :disabled="working"
              :aria-label="$t('assistant.batch.fileAction', { action: $t('assistant.batch.reselect'), name: file.name })"
              @click="pick(file.fileId, false)">{{ $t('assistant.batch.reselect') }}</button>
            <button class="gpcs-button gpcs-button--quiet" type="button" :disabled="working"
              :aria-label="$t('assistant.batch.fileAction', { action: $t('assistant.batch.replace'), name: file.name })"
              @click="pick(file.fileId, true)">{{ $t('assistant.batch.replace') }}</button>
            <button class="gpcs-button gpcs-button--quiet" type="button" :disabled="working"
              :aria-label="$t('assistant.batch.fileAction', { action: $t('assistant.batch.remove'), name: file.name })"
              @click="client.removeFile(file.fileId, instruction)">{{ $t('assistant.batch.remove') }}</button>
          </div>
        </li>
      </ul>
    </details>
    <div v-if="issues.length" class="research-assistant__upload-result" data-testid="assistant-batch-issues">
      <h4>{{ $t('assistant.batch.issues', { count: issues.length }) }}</h4>
      <ul class="research-assistant__draft-list">
        <li v-for="(item, index) in issues" :key="index">
          <strong v-if="item.location">{{ item.location }}</strong>
          {{ item.detail || translation('errors', item.code) }}
        </li>
      </ul>
    </div>
    <form v-if="noteAvailable" novalidate @submit.prevent="client.prepare(instruction)">
      <div class="research-assistant__draft-field">
        <label for="assistant-batch-note">{{ $t('assistant.batch.note') }}</label>
        <textarea id="assistant-batch-note" v-model="instruction" rows="3" maxlength="8000" :disabled="working" />
      </div>
      <button v-if="allReceived && (changed || status === 'needs_input' || status === 'collecting')" data-testid="assistant-batch-prepare"
        class="gpcs-button" :disabled="working">{{ $t('assistant.batch.prepare') }}</button>
    </form>
    <details v-if="preview" class="research-assistant__upload-result assistant-batch__details" data-testid="assistant-batch-preview">
      <summary><strong>{{ $t('assistant.batch.preview.title', { count: preview.measurementCount }) }}</strong></summary>
      <dl class="research-assistant__draft-meta assistant-batch__facts">
        <dt>{{ $t('assistant.batch.preview.name') }}</dt><dd>{{ preview.name }}</dd>
        <dt>{{ $t('assistant.batch.preview.author') }}</dt><dd>{{ preview.author }}</dd>
        <dt>{{ $t('assistant.batch.preview.date') }}</dt><dd>{{ preview.date }}</dd>
        <template v-if="preview.sourceId != null">
          <dt>{{ $t('assistant.batch.preview.sourceId') }}</dt>
          <dd>#{{ preview.sourceId }}<small v-if="preview.sourceIdLocation"> {{ preview.sourceIdLocation }}</small></dd>
        </template>
      </dl>
      <div v-if="preview.rows.length" class="assistant-batch__table" role="region" :aria-label="$t('assistant.batch.preview.rows', { count: preview.rows.length })" tabindex="0">
        <table>
          <thead>
            <tr>
              <th scope="col">{{ $t('assistant.batch.preview.sample') }}</th>
              <th scope="col">{{ $t('assistant.batch.preview.measurement') }}</th>
              <th scope="col">{{ $t('assistant.batch.preview.references') }}</th>
              <th scope="col">{{ $t('assistant.batch.preview.source') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, index) in preview.rows" :key="index">
              <td>{{ row.sampleId }}<small v-if="row.recordId !== row.sampleId">{{ row.recordId }}</small></td>
              <td>{{ row.name }}<small>{{ row.value ?? '—' }} {{ row.unit }}</small></td>
              <td>
                <small v-if="row.context">{{ row.context.name }}<template v-if="row.context.objectId"> #{{ row.context.objectId }}</template></small>
                <small v-for="(part, partIndex) in row.parts" :key="partIndex">{{ part.name }}<template v-if="part.objectId"> #{{ part.objectId }}</template></small>
              </td>
              <td>{{ row.location }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </details>
    <details v-if="listItems.length" :open="listItems.length <= 8" class="research-assistant__upload-result assistant-batch__details" data-testid="assistant-batch-items">
      <summary><strong>{{ $t('assistant.batch.items', { count: listItems.length }) }}</strong></summary>
      <ul class="assistant-batch__counts" :aria-label="$t('assistant.batch.itemCounts')">
        <li v-for="[key, count] in counts" :key="key"><strong>{{ count }}</strong> {{ translation('itemStatus', key) }}</li>
      </ul>
      <ul class="assistant-batch__list">
        <li v-for="(item, index) in listItems" :key="item.itemId ?? index">
          <div class="assistant-batch__item"><strong>{{ item.name }}</strong><span>{{ translation('itemStatus', item.status) }}</span></div>
          <p class="research-assistant__meta">
            {{ translation('kinds', item.kind) }}<span v-if="item.objectId"> #{{ item.objectId }}</span>
          </p>
          <p v-if="fileNames.has(item.fileId)" class="research-assistant__meta">{{ $t('assistant.batch.original', { name: fileNames.get(item.fileId) }) }}</p>
          <details v-if="item.locations?.length || item.evidence.length" class="assistant-batch__details">
            <summary>{{ $t(item.evidence.length ? 'assistant.batch.evidence' : 'assistant.batch.locations') }}</summary>
            <ul class="research-assistant__draft-list">
              <li v-for="(location, locationIndex) in item.locations" :key="'location-' + locationIndex">{{ location }}</li>
              <li v-for="(entry, evidenceIndex) in item.evidence.slice(0, 3)" :key="'evidence-' + evidenceIndex">{{ entry }}</li>
            </ul>
          </details>
          <a v-if="item.reportUrl" :href="item.reportUrl" target="_blank" rel="noopener noreferrer">{{ $t('assistant.batch.itemReport') }}</a>
        </li>
      </ul>
    </details>
    <div v-if="state.batchId" class="research-assistant__upload-actions">
      <button v-if="status === 'ready' && !changed" type="button" data-testid="assistant-batch-confirm"
        class="gpcs-button gpcs-button--primary" :disabled="working || !!state.issue" @click="client.confirm()">{{ $t('assistant.batch.confirm') }}</button>
      <button v-if="['running', 'partial'].includes(status) && !state.dirty" type="button" data-testid="assistant-batch-resume"
        class="gpcs-button" :disabled="working" @click="client.resume()">{{ $t('assistant.batch.resume') }}</button>
      <a v-if="result?.reviewUrl && !changed" data-testid="assistant-batch-review" class="gpcs-button" :href="result.reviewUrl" target="_blank" rel="noopener noreferrer">{{ $t('assistant.batch.review') }}</a>
      <a v-else-if="result?.reportUrl && (status !== 'ready' || !changed)" data-testid="assistant-batch-report" class="gpcs-button" :href="result.reportUrl" target="_blank" rel="noopener noreferrer">{{ $t('assistant.batch.report') }}</a>
      <button class="gpcs-button gpcs-button--quiet" type="button" data-testid="assistant-batch-refresh" :disabled="working"
        @click="client.refresh()">{{ $t('assistant.batch.refresh') }}</button>
      <button v-if="canReset" type="button" class="gpcs-button gpcs-button--quiet" :disabled="working"
        @click="client.startNew()">{{ $t('assistant.batch.startNew') }}</button>
    </div>
  </section>
</template>

<style scoped>
.assistant-batch__picker { display: grid; gap: 6px; }
.assistant-batch__details summary { cursor: pointer; color: var(--color-text-secondary); }
.assistant-batch__list { list-style: none; margin: 8px 0 0; padding: 0; overflow-wrap: anywhere; }
.assistant-batch__list > li { border-top: 1px solid var(--color-border-soft); padding: 8px 0; }
.assistant-batch__list .gpcs-button { padding-inline: 8px; }
.assistant-batch__list p { margin: 4px 0; }
.assistant-batch__list a { text-decoration: underline; }
.assistant-batch__item, .assistant-batch__counts { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px 12px; }
.assistant-batch__counts { justify-content: flex-start; list-style: none; margin: 8px 0 0; padding: 0 0 4px; }
.assistant-batch__facts { margin: 8px 0; }
.assistant-batch__table { overflow-x: auto; }
.assistant-batch__table:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }
.assistant-batch__table table { border-collapse: collapse; width: 100%; font-size: 13px; overflow-wrap: anywhere; }
.assistant-batch__table :is(th, td) { text-align: start; border-bottom: 1px solid var(--color-border-soft); padding: 6px; vertical-align: top; }
.assistant-batch__table small { display: block; font-size: inherit; color: var(--color-text-secondary); }
.assistant-batch textarea { width: 100%; }
</style>
