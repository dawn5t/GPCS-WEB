<script setup>
import { computed, getCurrentInstance, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { createAssistantExperimentUpload, createResearchAssistant, assistantSourceRoute, assistantDisplayTurns, assistantNextCursor, shouldSubmitComposerKey } from '../utils/researchAssistant.js'
import { createAssistantExperimentDraft } from '../utils/assistantExperimentDraft.js'
import { createAssistantMethodDraft } from '../utils/assistantMethodDraft.js'
import { createAssistantPartDraft } from '../utils/assistantPartDraft.js'
import { createAssistantContextDraft } from '../utils/assistantContextDraft.js'
import { createAssistantBatch } from '../utils/assistantBatch.js'
import { buildExperimentLinkRequest, createExperimentLinkSelection, experimentLinkOutcome } from '../utils/assistantExperimentLinks.js'
import '../assets/ResearchAssistant.css'
import { renderSafeNote } from '../utils/safeRichText.js'
import { assistantAnswerMarkdown, copyAssistantMarkdown } from '../utils/assistantMarkdown.js'
import { initialAssistantWindow, fitAssistantWindow, moveAssistantWindow, resizeAssistantWindow } from '../utils/assistantWindow.js'
import AssistantCopyButton from './AssistantCopyButton.vue'
import AssistantExperimentEntry from './AssistantExperimentEntry.vue'
import AssistantFieldActions from './AssistantFieldActions.vue'
import AssistantMethodEntry from './AssistantMethodEntry.vue'
import AssistantGenBankEntry from './AssistantGenBankEntry.vue'
import AssistantBatchEntry from './AssistantBatchEntry.vue'

const props = defineProps({ open: Boolean })
const emit = defineEmits(['close'])
const route = useRoute()
const router = useRouter()
const { t, te, locale } = useI18n()
const context = getCurrentInstance().appContext.app.$context
const state = ref({ phase: 'closed', turns: [], scope: null })
const uploadClient = createAssistantExperimentUpload({ onChange: value => { uploadState.value = value } })
const uploadState = ref(uploadClient.state)
const batchClient = createAssistantBatch({ onChange: value => { batchState.value = value } })
const batchState = ref(batchClient.state)
const draftClient = createAssistantExperimentDraft({ onChange: value => { draftState.value = value } })
const draftState = ref(draftClient.state)
const methodClient = createAssistantMethodDraft({ onChange: value => { methodState.value = value } })
const methodState = ref(methodClient.state)
const partClient = createAssistantPartDraft({ onChange: value => { partState.value = value } })
const partState = ref(partClient.state)
const contextDraftClient = createAssistantContextDraft({ onChange: value => { contextDraftState.value = value } })
const contextDraftState = ref(contextDraftClient.state)
const linkSelection = createExperimentLinkSelection()
const pendingLink = ref(linkSelection.read())
const linkBusy = ref(false)
const linkError = ref(null)
const staleLink = ref(false)
let lastLinkReceipt
let navigation = 0
const modeKey = 'gpcs.assistant.mode'
const entryKey = 'gpcs.assistant.entry-type'
const preferredMode = ref('ask')
const preferredEntry = ref('batch')
const entryTypes = ['batch', 'experiment', 'method', 'part', 'context']
try {
  if (sessionStorage.getItem(modeKey) === 'data-entry') preferredMode.value = 'data-entry'
  const savedEntry = sessionStorage.getItem(entryKey)
  if (entryTypes.includes(savedEntry)) preferredEntry.value = savedEntry
} catch { /* The selection remains available in this window. */ }
const methodAvailable = computed(() => uploadState.value.methodAvailable && methodState.value.available)
const partAvailable = computed(() => uploadState.value.partAvailable && partState.value.available)
const contextAvailable = computed(() => uploadState.value.contextAvailable && contextDraftState.value.available)
const availableEntries = computed(() => {
  const available = { batch: uploadState.value.batchAvailable, experiment: uploadState.value.experimentAvailable, method: methodAvailable.value, part: partAvailable.value, context: contextAvailable.value }
  return entryTypes.filter(type => available[type])
})
const dataEntryAvailable = computed(() => availableEntries.value.length > 0)
const mode = computed(() => dataEntryAvailable.value ? preferredMode.value : 'ask')
const entryType = computed(() => availableEntries.value.includes(preferredEntry.value) ? preferredEntry.value : availableEntries.value[0])
const batchVisible = computed(() => props.open && mode.value === 'data-entry' && entryType.value === 'batch')
const linkKind = computed(() => draftState.value.draft && pendingLink.value?.kind === entryType.value ? entryType.value : null)
const linkObjectStates = { method: methodState, part: partState, context: contextDraftState }
const linkObjectClients = { method: methodClient, part: partClient, context: contextDraftClient }
const linkObjectState = computed(() => linkObjectStates[linkKind.value]?.value)
const linkRequest = computed(() => {
  const objectState = linkObjectState.value
  if (!objectState?.available || objectState.busy || objectState.error || linkBusy.value || draftState.value.busy || linkError.value === 'status_unavailable') return null
  return buildExperimentLinkRequest(draftState.value.draft, pendingLink.value, linkKind.value, objectState.draft, availableEntries.value)
})
const dataModeButton = ref(null)
const input = ref(null)
const draft = ref('')
const body = ref(null)
const historyOpen = ref(false)
const manualCopy = ref(null)
const copyField = ref(null)
const copied = ref('')
const viewport = () => ({ width: window.innerWidth, height: window.innerHeight })
const desktop = ref(window.innerWidth >= 768)
const geometry = ref(initialAssistantWindow(viewport()))
const interaction = ref(null)
const resizeEdges = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']
const windowStyle = computed(() => desktop.value ? { left: `${geometry.value.x}px`, top: `${geometry.value.y}px`, width: `${geometry.value.width}px`, height: `${geometry.value.height}px`, right: 'auto', bottom: 'auto' } : {})
let opener
let copyGeneration = 0
let copyTimer
let viewGeneration = 0
const client = createResearchAssistant({ getContext: () => context?.getContext(), getLocale: () => locale.value, onChange: value => { state.value = value } })
const busy = computed(() => !!state.value.historyDeleting || ['loading_scope', 'loading_history', 'submitting'].includes(state.value.phase))
const canSend = computed(() => !busy.value && Boolean(state.value.scope?.available) && !(state.value.retryable && !state.value.canReviseFailed) && state.value.resumable !== false && Boolean(draft.value.trim()))
const pageObject = computed(() => ['part', 'experiment', 'method', 'context'].includes(route.name) && /^[1-9]\d*$/.test(String(route.params.ID)) ? { type: route.name, id: String(route.params.ID) } : null)
const candidates = computed(() => state.value.resumable && state.value.phase === 'choosing' ? state.value.turns.at(-1)?.answer.candidates || [] : [])
const label = object => `${t('assistant.' + object.type)} #${object.id}`
const candidateName = candidate => candidate.referenceScope && (!candidate.name || candidate.name === candidate.id)
  ? t('assistant.referenceScope.' + candidate.referenceScope) : candidate.name
const placeholder = computed(() => pageObject.value?.type === 'context' ? 'assistant.contextPlaceholder' : pageObject.value?.type === 'method' ? 'assistant.methodPlaceholder' : !pageObject.value ? 'assistant.catalogPlaceholder' :
  pageObject.value.type === 'experiment' ? 'assistant.experimentPlaceholder' : 'assistant.placeholder')
const sourceRoute = source => assistantSourceRoute(source, context?.getContext())
const errorText = code => te('assistant.errors.' + code) ? t('assistant.errors.' + code) : t('assistant.errors.general')
const historyErrorText = computed(() => state.value.historyErrorOperation === 'delete'
  ? (state.value.historyError === 'turn_in_progress' ? errorText(state.value.historyError) : t('assistant.historyDeleteFailed'))
  : (state.value.historyError === 'network_error' ? t('assistant.historyLoadFailed') : errorText(state.value.historyError)))
const messages = computed(() => assistantDisplayTurns(state.value.turns).map(turn => {
  const markdown = assistantAnswerMarkdown(turn.answer, { t: key => t('assistant.' + key, {}, { locale: turn.answer.answerLanguage ?? 'zh' }), sourceUrl: (source, section) => {
    const target = sourceRoute(source)
    if (target && source.entityType === 'experiment' && section === 'records') target.hash = '#experiment-records'
    return target ? new URL(router.resolve(target).href, window.location.origin).href : ''
  } })
  return { ...turn, markdown, questionHtml: renderSafeNote(turn.message, { allowImages: false }), answerHtml: renderSafeNote(markdown, { allowImages: false }) }
}))

function resetWindow() { geometry.value = initialAssistantWindow(viewport()) }
function beginWindow(event, kind = 'move') {
  if (!desktop.value || event.button !== 0 || (kind === 'move' && event.target.closest('button,a,input,textarea'))) return
  event.preventDefault()
  endWindow()
  interaction.value = { pointerId: event.pointerId, kind, x: event.clientX, y: event.clientY, rect: { ...geometry.value } }
  // Continue a mouse gesture when its pointer leaves the title bar or resize edge.
  window.addEventListener('pointermove', updateWindow)
  window.addEventListener('pointerup', endWindow)
  window.addEventListener('pointercancel', endWindow)
  window.addEventListener('blur', endWindow)
}
function updateWindow(event) {
  const active = interaction.value
  if (!active || active.pointerId !== event.pointerId) return
  if (!event.buttons) { endWindow(); return }
  const dx = event.clientX - active.x, dy = event.clientY - active.y
  geometry.value = active.kind === 'move' ? moveAssistantWindow(active.rect, dx, dy, viewport()) : resizeAssistantWindow(active.rect, active.kind, dx, dy, viewport())
}
function endWindow() {
  interaction.value = null
  window.removeEventListener('pointermove', updateWindow)
  window.removeEventListener('pointerup', endWindow)
  window.removeEventListener('pointercancel', endWindow)
  window.removeEventListener('blur', endWindow)
}
function resizeViewport() {
  endWindow()
  desktop.value = window.innerWidth >= 768
  if (desktop.value) geometry.value = fitAssistantWindow(geometry.value, viewport())
}
function windowKeys(event, resize = false) {
  if (!desktop.value || (!resize && event.target !== event.currentTarget)) return
  const delta = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[event.key]
  if (!delta) return
  event.preventDefault(); event.stopPropagation()
  geometry.value = resize ? resizeAssistantWindow(geometry.value, 'se', ...delta, viewport()) : moveAssistantWindow(geometry.value, ...delta, viewport())
}
function newConversation(message = '') {
  ++viewGeneration
  client.newConversation(); draft.value = message; historyOpen.value = false
  nextTick(() => input.value?.focus())
}
async function toggleHistory() {
  historyOpen.value = !historyOpen.value
  if (historyOpen.value) await client.loadConversations()
}
async function selectConversation(id) {
  ++viewGeneration
  await client.loadConversation(id)
  if (state.value.conversationId === id && state.value.phase !== 'failed') { historyOpen.value = false; draft.value = '' }
}
async function deleteConversation(id) {
  const token = viewGeneration, selected = state.value.conversationId
  const previousDraft = draft.value, scopeKey = state.value.scope?.scopeKey
  await client.deleteConversation(id)
  if (token === viewGeneration && selected === id && state.value.conversationId === null
      && scopeKey === state.value.scope?.scopeKey && !state.value.historyError && draft.value === previousDraft) draft.value = ''
}
function formatDate(value) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString(locale.value, { dateStyle: 'short', timeStyle: 'short' })
}
async function copy(text, id) {
  const token = ++copyGeneration
  clearTimeout(copyTimer)
  const scopeKey = state.value.scope?.scopeKey, cid = state.value.conversationId
  copied.value = ''
  const success = await copyAssistantMarkdown(text)
  if (token !== copyGeneration || !props.open || scopeKey !== state.value.scope?.scopeKey || cid !== state.value.conversationId) return
  if (success) {
    copied.value = id
    copyTimer = setTimeout(() => { if (token === copyGeneration) copied.value = '' }, 1500)
  }
  else {
    manualCopy.value = text
    await nextTick()
    if (token === copyGeneration) { copyField.value?.focus(); copyField.value?.select() }
  }
}
function followMarkdownLink(event) {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  const anchor = event.target.closest('a[href]')
  if (!anchor) return
  const target = new URL(anchor.href, window.location.href)
  const match = /^\/(part|experiment|method|context)\/([1-9]\d*)$/.exec(target.pathname)
  if (target.origin !== window.location.origin || !match) return
  event.preventDefault()
  router.push({ name: match[1], params: { ID: match[2] }, query: context?.getContext() ? { context: context.getContext() } : {}, hash: match[1] === 'experiment' && target.hash === '#experiment-records' ? target.hash : '' })
}
async function send(selection = null) {
  if (!selection && !canSend.value) return
  historyOpen.value = false
  const text = selection ? `${t('assistant.choose')}: ${selection.name}` : draft.value
  const count = state.value.turns.length
  await client.send(text, pageObject.value, { selection })
  if (draft.value === text && (state.value.turns.length !== count || ['ready', 'choosing'].includes(state.value.phase))) draft.value = ''
  if (props.open) await client.loadConversations()
}
function onComposerKeydown(event) {
  if (!shouldSubmitComposerKey(event)) return
  event.preventDefault()
  if (!event.repeat && canSend.value) send()
}
function close() { emit('close') }
function selectMode(value) {
  ++navigation
  preferredMode.value = value
  try { sessionStorage.setItem(modeKey, value) } catch { /* The mode remains available in this window. */ }
}
function selectEntry(value) {
  preferredEntry.value = value
  try { sessionStorage.setItem(entryKey, value) } catch { /* The selection remains available in this window. */ }
}
function chooseEntry(value) {
  ++navigation
  selectEntry(value)
}
function openReference(reference) {
  const selection = linkSelection.begin(draftState.value.draft, reference, availableEntries.value)
  if (!selection) return
  pendingLink.value = selection
  staleLink.value = false
  linkError.value = null
  lastLinkReceipt = null
  chooseEntry(selection.kind)
}
function clearReference() {
  linkSelection.clear()
  pendingLink.value = null
  linkError.value = null
  lastLinkReceipt = null
}
function returnToExperiment() {
  clearReference()
  chooseEntry('experiment')
}
async function resolveLink(action) {
  if (linkBusy.value || !pendingLink.value) return
  const selection = pendingLink.value
  const view = viewGeneration
  const destination = navigation
  linkBusy.value = true
  try {
    await action()
    if (!props.open || view !== viewGeneration || pendingLink.value !== selection) return
    const { draft, error } = draftState.value
    const outcome = experimentLinkOutcome(draft, selection, lastLinkReceipt, error)
    if (outcome === 'pending') {
      linkError.value = error
      return
    }
    clearReference()
    staleLink.value = outcome === 'stale' && error !== 'version_conflict'
    if (destination === navigation) selectEntry('experiment')
  } finally {
    linkBusy.value = false
  }
}
function linkReference() {
  const request = linkRequest.value
  if (!request) return
  lastLinkReceipt = linkObjectState.value.draft.receipt
  return resolveLink(() => draftClient.link(request))
}
function recheckLinkObject() {
  const state = linkObjectState.value
  if (!state?.draft || state.busy || state.error) return
  return linkObjectClients[linkKind.value].recheck(state.draft.version, { checkVerified: true })
}
function containMobileFocus(event) {
  if (!window.matchMedia('(max-width: 767px)').matches) return
  const controls = [...event.currentTarget.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]')].filter(element => (element.tabIndex >= 0 || element.matches('summary:not([tabindex])')) && element.getClientRects().length)
  const first = controls[0], last = controls.at(-1)
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
}
function escape(event) { if (props.open && event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); close() } }
watch(() => props.open, async open => {
  if (open) {
    opener = document.activeElement
    client.open().then(() => { if (props.open) client.loadConversations() })
    const uploadOpening = uploadClient.open()
    if (preferredMode.value === 'data-entry') await uploadOpening
    await nextTick()
    if (props.open && (document.activeElement === opener || document.activeElement === document.body)) {
      (mode.value === 'data-entry' ? dataModeButton.value : input.value)?.focus()
    }
  } else {
    ++viewGeneration
    ++copyGeneration; clearTimeout(copyTimer); manualCopy.value = null; copied.value = ''
    uploadClient.close()
    batchClient.close()
    draftClient.close()
    methodClient.close()
    partClient.close()
    contextDraftClient.close()
    client.close()
    endWindow()
    await nextTick(); opener?.focus?.()
  }
})
watch(() => uploadState.value.draftsAvailable, available => {
  if (props.open) draftClient.open(available)
})
watch(() => uploadState.value.methodAvailable, available => {
  if (props.open) methodClient.open(available)
})
watch(() => uploadState.value.partAvailable, available => {
  if (props.open) partClient.open(available)
})
watch(() => uploadState.value.contextAvailable, available => {
  if (props.open) contextDraftClient.open(available)
})
watch(() => uploadState.value.batchLimits, limits => {
  if (props.open && limits) batchClient.open(limits)
  else batchClient.close()
})
watch(() => draftState.value.error, error => {
  if (error === 'denied') uploadClient.close()
})
watch(() => [draftState.value.draft, draftState.value.busy, availableEntries.value, linkBusy.value], ([current, busy, entries, linking]) => {
  if (!current || busy || linking) return
  const restored = linkSelection.restore(current, entries, pendingLink.value ?? undefined)
  if (pendingLink.value && !restored && preferredEntry.value === pendingLink.value.kind) {
    staleLink.value = true
    selectEntry('experiment')
  }
  if (pendingLink.value && !restored) clearReference()
  pendingLink.value = restored
})
// Ordinary site links omit the query string; retain the existing session hint.
watch(() => route.query.context, value => { if (value != null) context?.updateContext() })
watch(() => context?.getContext(), () => {
  ++viewGeneration
  client.reset()
  uploadClient.close()
  batchClient.close()
  draftClient.close()
  methodClient.close()
  partClient.close()
  contextDraftClient.close()
  if (props.open) {
    client.open().then(() => client.loadConversations())
    uploadClient.open()
  }
})
watch(() => state.value.turns.at(-1)?.answer.requestId, async () => { await nextTick(); if (body.value) body.value.scrollTop = body.value.scrollHeight })
watch([() => state.value.conversationId, () => state.value.scope?.scopeKey], () => { ++copyGeneration; clearTimeout(copyTimer); manualCopy.value = null; copied.value = '' })
document.addEventListener('keydown', escape)
window.addEventListener('resize', resizeViewport)
onBeforeUnmount(() => { ++viewGeneration; ++copyGeneration; clearTimeout(copyTimer); client.close(); uploadClient.close(); batchClient.close(); draftClient.close(); methodClient.close(); partClient.close(); contextDraftClient.close(); endWindow(); document.removeEventListener('keydown', escape); window.removeEventListener('resize', resizeViewport) })
</script>

<template>
  <aside v-if="open" id="research-assistant" class="research-assistant" :class="{ 'research-assistant--interacting': interaction }" :style="windowStyle" role="region" :aria-label="$t('assistant.title')" @keydown.tab="containMobileFocus">
    <header class="research-assistant__header" :tabindex="desktop ? 0 : -1" :aria-label="$t('assistant.moveWindow')" @pointerdown="beginWindow($event)" @keydown="windowKeys($event)">
      <h2>{{ $t('assistant.title') }}</h2>
      <div class="research-assistant__actions">
        <button v-if="desktop" class="gpcs-button gpcs-button--quiet" type="button" data-assistant-action="reset-window" @click="resetWindow">{{ $t('assistant.resetWindow') }}</button>
        <button class="gpcs-button gpcs-button--quiet" type="button" data-assistant-action="close" @click="close">{{ $t('assistant.close') }}</button>
      </div>
    </header>
    <div v-if="dataEntryAvailable" class="research-assistant__toolbar research-assistant__modes" role="group" :aria-label="$t('assistant.mode.label')">
      <button class="gpcs-button" :class="mode === 'ask' ? 'gpcs-button--primary' : 'gpcs-button--quiet'" type="button" data-testid="assistant-mode-ask" :aria-pressed="mode === 'ask'" @click="selectMode('ask')">{{ $t('assistant.mode.ask') }}</button>
      <button ref="dataModeButton" class="gpcs-button" :class="mode === 'data-entry' ? 'gpcs-button--primary' : 'gpcs-button--quiet'" type="button" data-testid="assistant-mode-data-entry" :aria-pressed="mode === 'data-entry'" @click="selectMode('data-entry')">{{ $t('assistant.mode.dataEntry') }}</button>
    </div>
    <div v-show="mode === 'ask'" class="research-assistant__toolbar">
      <button class="gpcs-button" type="button" data-assistant-action="new" :disabled="!state.scope?.available" @click="newConversation()">{{ $t('assistant.newConversation') }}</button>
      <button class="gpcs-button gpcs-button--quiet" type="button" data-assistant-action="history" :aria-expanded="historyOpen" aria-controls="assistant-history" :disabled="busy" @click="toggleHistory">{{ $t('assistant.history') }}<span v-if="state.historyTotal"> ({{ state.historyTotal }})</span></button>
      <span v-if="state.historyLoading" role="status">{{ $t('assistant.loading_history') }}</span>
    </div>
    <section v-if="historyOpen" v-show="mode === 'ask'" id="assistant-history" class="research-assistant__history" :aria-label="$t('assistant.history')">
      <p v-if="!state.conversations?.length && !state.historyLoading">{{ $t('assistant.noHistory') }}</p>
      <ul>
        <li v-for="item in state.conversations" :key="item.conversationId">
          <button type="button" class="research-assistant__history-item" :aria-current="item.conversationId === state.conversationId ? 'true' : undefined" :disabled="busy" @click="selectConversation(item.conversationId)">
            <strong>{{ item.title }}</strong><span>{{ formatDate(item.updatedAt) }}</span><span>{{ $t('assistant.turnCount', item.turnCount) }}</span><span v-if="!item.resumable">{{ $t('assistant.archived') }}</span>
          </button>
          <button class="gpcs-button gpcs-button--quiet" type="button" :aria-label="$t('assistant.deleteConversation') + ': ' + item.title" :disabled="busy || state.historyLoading" @click="deleteConversation(item.conversationId)">{{ $t('assistant.delete') }}</button>
        </li>
      </ul>
      <button v-if="state.historyHasMore" class="gpcs-button" type="button" :disabled="state.historyLoading" @click="client.loadConversations({ more: true })">{{ $t('assistant.moreConversations') }}</button>
      <p class="research-assistant__meta">{{ $t('assistant.historyStorage') }}</p>
    </section>
    <p v-if="state.historyError" v-show="mode === 'ask'" class="research-assistant__history-error" role="status">{{ historyErrorText }}</p>
    <div v-if="availableEntries.length > 1" v-show="mode === 'data-entry'" class="research-assistant__toolbar" role="group" :aria-label="$t('assistant.entryType.label')">
      <button v-for="type in availableEntries" :key="type" :data-testid="'assistant-entry-type-' + type" class="gpcs-button" :class="entryType === type ? '' : 'gpcs-button--quiet'"
        type="button" :aria-pressed="entryType === type" @click="chooseEntry(type)">{{ $t('assistant.entryType.' + type) }}</button>
    </div>
    <div v-if="mode === 'data-entry' && linkKind" class="research-assistant__toolbar" role="group" :aria-label="$t('assistant.experimentDraft.title')">
      <p data-testid="experiment-link-pending" role="status">{{ draftState.busy === 'link' ? $t('assistant.experimentDraft.busy.link') : pendingLink.alias ? $t('assistant.experimentLinks.fillingAlias', { alias: pendingLink.alias, version: pendingLink.version }) : $t('assistant.experimentLinks.fillingMethod', { version: pendingLink.version }) }}</p>
      <p v-if="linkError && !linkBusy" data-testid="experiment-link-error" role="status">{{ $t('assistant.experimentDraft.errors.' + linkError) }}</p>
      <button v-if="linkRequest" data-testid="experiment-link-return" class="gpcs-button gpcs-button--primary" type="button" @click="linkReference">{{ $t('assistant.experimentLinks.return') }}</button>
      <button v-if="linkError === 'link_unverified' && linkObjectState?.draft?.receipt?.status === 'verified'" data-testid="experiment-link-recheck-object" class="gpcs-button" type="button" :disabled="linkBusy || Boolean(linkObjectState?.busy) || Boolean(linkObjectState?.error)" @click="recheckLinkObject">{{ $t('assistant.experimentLinks.recheckObject') }}</button>
      <button v-if="linkError === 'status_unavailable'" data-testid="experiment-link-recover" class="gpcs-button" type="button" :disabled="linkBusy" @click="resolveLink(draftClient.recover)">{{ $t('assistant.experimentDraft.recover') }}</button>
      <button class="gpcs-button gpcs-button--quiet" type="button" :disabled="linkBusy" @click="returnToExperiment">{{ $t('assistant.experimentLinks.cancel') }}</button>
    </div>
    <div v-if="uploadState.batchAvailable" v-show="batchVisible" class="research-assistant__body">
      <AssistantBatchEntry :client="batchClient" :state="batchState" :target-label="uploadState.targetLabel"
        :limits="uploadState.batchLimits" :active="batchVisible" />
    </div>
    <div v-if="uploadState.experimentAvailable" v-show="mode === 'data-entry' && entryType === 'experiment'" class="research-assistant__body">
      <p v-if="staleLink" role="status">{{ $t('assistant.experimentLinks.changed') }}</p>
      <AssistantExperimentEntry :upload="uploadState" :drafts="draftState" :enabled-kinds="availableEntries" :context-key="context?.getContext() || ''"
        @quick-submit="uploadClient.submit" @quick-recover="uploadClient.refresh" @quick-new="uploadClient.startNew"
        @draft-create="draftClient.create" @draft-recover="draftClient.recover" @draft-new="draftClient.startNew"
        @draft-edit="draftClient.edit" @draft-suggest="draftClient.suggest" @draft-confirm="draftClient.confirm" @draft-recheck="draftClient.recheck" @select-reference="openReference" />
    </div>
    <div v-if="methodAvailable" v-show="mode === 'data-entry' && entryType === 'method'" class="research-assistant__body">
      <AssistantMethodEntry :state="methodState" :target-label="uploadState.targetLabel" :context-key="context?.getContext() || ''"
        @create="methodClient.create" @edit="methodClient.edit" @confirm="methodClient.confirm" @recover="methodClient.recover"
        @recheck="methodClient.recheck" @new="methodClient.startNew" />
    </div>
    <div v-if="partAvailable" v-show="mode === 'data-entry' && entryType === 'part'" class="research-assistant__body">
      <AssistantGenBankEntry type="part" :state="partState" :target-label="uploadState.targetLabel" :context-key="context?.getContext() || ''"
        @create="partClient.create" @edit="partClient.edit" @confirm="partClient.confirm" @recover="partClient.recover"
        @recheck="partClient.recheck" @new="partClient.startNew" />
    </div>
    <div v-if="contextAvailable" v-show="mode === 'data-entry' && entryType === 'context'" class="research-assistant__body">
      <AssistantGenBankEntry type="context" :state="contextDraftState" :target-label="uploadState.targetLabel" :context-key="context?.getContext() || ''"
        @create="contextDraftClient.create" @edit="contextDraftClient.edit" @confirm="contextDraftClient.confirm" @recover="contextDraftClient.recover"
        @recheck="contextDraftClient.recheck" @new="contextDraftClient.startNew" />
    </div>
    <div v-show="mode === 'ask'" ref="body" class="research-assistant__body">
      <section class="research-assistant__guide" :aria-label="$t('assistant.guideTitle')">
        <strong>{{ $t('assistant.guideTitle') }}</strong>
        <p>{{ $t('assistant.guideText') }}</p>
        <p v-if="pageObject">{{ $t('assistant.pageObject') }}: {{ label(pageObject) }}</p>
        <p v-if="!state.scope" role="status">{{ $t('assistant.scopePending') }}</p>
        <p v-else-if="!state.scope.available" role="status">{{ errorText(state.scope.reasonCode) }}</p>
      </section>
      <p v-if="state.resumable === false" class="research-assistant__archive-notice" role="status">{{ $t('assistant.archivedNotice') }}</p>
      <button v-if="state.hasEarlier" class="gpcs-button" type="button" :disabled="busy" @click="client.loadConversation(state.conversationId, { earlier: true })">{{ $t('assistant.earlierMessages') }}</button>
      <article v-for="(turn, index) in messages" :key="turn.answer.requestId" class="research-assistant__turn">
        <div class="research-assistant__message-header"><strong>{{ $t('assistant.question') }}</strong><AssistantCopyButton data-assistant-action="copy-question" :label="$t('assistant.copyQuestion')" :copied="copied === turn.answer.requestId + ':question'" @copy="copy(turn.message, turn.answer.requestId + ':question')" /></div>
        <div class="research-assistant__markdown research-assistant__question" @click="followMarkdownLink" v-html="turn.questionHtml"></div>
        <p v-if="turn.pageObject" class="research-assistant__meta">{{ $t('assistant.sentObject') }}: {{ label(turn.pageObject) }}</p>
        <div class="research-assistant__message-header"><strong>{{ $t('assistant.answer') }}</strong><AssistantCopyButton data-assistant-action="copy-answer" :label="$t('assistant.copyReply')" :copied="copied === turn.answer.requestId" @copy="copy(turn.markdown, turn.answer.requestId)" /></div>
        <div class="research-assistant__markdown" @click="followMarkdownLink" v-html="turn.answerHtml"></div>
        <AssistantFieldActions :answer="turn.answer" :context-key="context?.getContext() || ''" />
        <button v-if="index === messages.length - 1 && state.resumable && assistantNextCursor(turn.answer) && !['search_changed', 'source_changed', 'page_expired'].includes(state.error)" class="gpcs-button" type="button" data-assistant-action="more-experiments" :disabled="busy || state.retryable" @click="client.moreExperiments()">{{ $t('assistant.continueQuery') }}</button>
        <button v-if="index === messages.length - 1 && ['search_changed', 'source_changed', 'page_expired'].includes(state.error)" class="gpcs-button" type="button" :disabled="busy" @click="newConversation(turn.message)">{{ $t('assistant.restartSearch') }}</button>
        <button v-if="state.resumable === false" class="gpcs-button gpcs-button--quiet" type="button" data-assistant-action="ask-again" @click="newConversation(turn.message)">{{ $t('assistant.askAgain') }}</button>
        <div v-if="index === messages.length - 1" class="research-assistant__candidates">
          <button v-for="candidate in candidates" :key="candidate.candidateId" class="gpcs-button" :disabled="busy" @click="send(candidate)">{{ candidateName(candidate) }}（{{ label(candidate) }}）<span v-if="candidate.experimentId"> {{ $t('assistant.experiment') }} #{{ candidate.experimentId }}</span></button>
        </div>
      </article>
      <section v-if="manualCopy !== null" class="research-assistant__manual-copy">
        <label for="assistant-copy-text">{{ $t('assistant.copyFailed') }}</label>
        <textarea id="assistant-copy-text" ref="copyField" :value="manualCopy" readonly rows="6" />
        <button class="gpcs-button" type="button" @click="manualCopy = null">{{ $t('assistant.close') }}</button>
      </section>
    </div>
    <form v-show="mode === 'ask'" class="research-assistant__composer" novalidate @submit.prevent="send()">
      <p role="status" aria-live="polite">{{ state.historyDeleting ? $t('assistant.deletingHistory') : busy ? $t('assistant.' + state.phase) : state.error ? errorText(state.error) : '' }}</p>
      <div v-if="state.error" class="research-assistant__actions">
        <button class="gpcs-button" type="button" :disabled="busy" @click="client.retry()">{{ $t(state.canReviseFailed ? 'assistant.retryQuery' : state.retryable ? 'assistant.recover' : 'assistant.refresh') }}</button>
        <button v-if="['unauthenticated', 'forbidden'].includes(state.error)" class="gpcs-button" type="button" @click="context?.redirectToLogin()">{{ $t('assistant.login') }}</button>
        <button v-if="!state.retryable" class="gpcs-button" type="button" @click="newConversation()">{{ $t('assistant.newConversation') }}</button>
      </div>
      <label for="assistant-question">{{ $t('assistant.question') }}</label>
      <textarea id="assistant-question" ref="input" v-model="draft" rows="3" maxlength="2000" :disabled="state.resumable === false" :placeholder="$t(placeholder)" @keydown="onComposerKeydown" />
      <div class="research-assistant__actions">
        <span class="research-assistant__composer-meta"><span>{{ draft.length }} / 2000</span><span class="research-assistant__shortcut-hint">{{ $t('assistant.composerShortcutHint') }}</span></span>
        <button class="gpcs-button gpcs-button--primary" :disabled="!canSend">{{ $t('assistant.send') }}</button>
      </div>
    </form>
    <button v-for="edge in resizeEdges" :key="edge" class="research-assistant__resize" :class="'research-assistant__resize--' + edge" type="button" :tabindex="edge === 'se' && desktop ? 0 : -1" :aria-label="$t('assistant.resizeWindow') + ' ' + edge" @pointerdown="beginWindow($event, edge)" @keydown="windowKeys($event, true)"><span v-if="edge === 'se'" aria-hidden="true">↘</span></button>
  </aside>
</template>
