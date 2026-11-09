<script setup>
import { computed, getCurrentInstance, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { createResearchAssistant, assistantDisplayValue, assistantSourceRoute, assistantEnvironmentText } from '../utils/researchAssistant.js'
import '../assets/ResearchAssistant.css'

const props = defineProps({ open: Boolean })
const emit = defineEmits(['close'])
const route = useRoute()
const { t, te } = useI18n()
const context = getCurrentInstance().appContext.app.$context
const state = ref({ phase: 'closed', turns: [], scope: null })
const input = ref(null)
const draft = ref('')
let opener
const client = createResearchAssistant({ getContext: () => context?.getContext(), onChange: value => { state.value = value } })
const busy = computed(() => ['loading_scope', 'submitting'].includes(state.value.phase))
const pageObject = computed(() => ['part', 'experiment'].includes(route.name) && /^[1-9]\d*$/.test(String(route.params.ID)) ? { type: route.name, id: String(route.params.ID) } : null)
const candidates = computed(() => state.value.phase === 'choosing' ? state.value.turns.at(-1)?.answer.candidates || [] : [])
const display = value => assistantDisplayValue(value, t('assistant.missing'))
const environmentText = value => assistantEnvironmentText(value, { missing: t('assistant.missing'), unknown: t('assistant.unknown'), distribution: t('assistant.distribution') })
const label = object => object ? `${t('assistant.' + object.type)} #${object.id}` : t('assistant.noObject')
const sourceRoute = source => assistantSourceRoute(source, context?.getContext())
const errorText = code => te('assistant.errors.' + code) ? t('assistant.errors.' + code) : t('assistant.errors.general')
async function send(selection = null) {
  const text = selection ? `${t('assistant.choose')}: ${selection.name}` : draft.value
  const count = state.value.turns.length
  await client.send(text, pageObject.value, selection)
  if (draft.value === text && (state.value.turns.length !== count || ['ready', 'choosing'].includes(state.value.phase))) draft.value = ''
}
function close() { emit('close') }
function containMobileFocus(event) {
  if (!window.matchMedia('(max-width: 767px)').matches) return
  const controls = [...event.currentTarget.querySelectorAll('button:not(:disabled), a[href], textarea')]
  const first = controls[0], last = controls.at(-1)
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
}
function escape(event) { if (props.open && event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); close() } }
watch(() => props.open, async open => {
  if (open) {
    opener = document.activeElement
    client.open()
    await nextTick(); input.value?.focus()
  } else {
    client.close()
    await nextTick(); opener?.focus?.()
  }
})
// Ordinary site links omit the query string; retain the existing session hint.
watch(() => route.query.context, value => { if (value != null) context?.updateContext() })
watch(() => context?.getContext(), () => {
  client.reset()
  if (props.open) client.open()
})
document.addEventListener('keydown', escape)
onBeforeUnmount(() => { client.close(); document.removeEventListener('keydown', escape) })
</script>

<template>
  <aside v-if="open" id="research-assistant" class="research-assistant" role="region" :aria-label="$t('assistant.title')" @keydown.tab="containMobileFocus">
    <header class="research-assistant__header">
      <h2>{{ $t('assistant.title') }}</h2>
      <button class="gpcs-button gpcs-button--quiet" type="button" @click="close">{{ $t('assistant.close') }}</button>
    </header>
    <div class="research-assistant__body">
      <section class="research-assistant__scope" :aria-label="$t('assistant.scope')">
        <strong>{{ $t('assistant.scope') }}</strong>
        <template v-if="state.scope">
          <p>{{ state.scope.source || 'GPCS' }}</p>
          <p>{{ state.scope.scopeLabel }}</p>
          <p class="research-assistant__metadata"><span>{{ $t('assistant.readOnly') }}</span><span>{{ $t('assistant.' + (state.scope.accessMode || 'shared')) }}</span></p>
          <p>{{ (state.scope.recordTypes || []).map(type => $t('assistant.' + type)).join('、') }}</p>
          <p v-if="!state.scope.available">{{ errorText(state.scope.reasonCode) }}</p>
        </template>
        <p v-else>{{ $t('assistant.scopePending') }}</p>
        <p>{{ $t('assistant.pageObject') }}: {{ label(pageObject) }}</p>
      </section>
      <p v-if="!state.turns.length" class="research-assistant__intro">{{ $t('assistant.intro') }}</p>
      <article v-for="(turn, index) in state.turns" :key="turn.answer.requestId" class="research-assistant__turn">
        <p class="research-assistant__question">{{ turn.message }}</p>
        <p class="research-assistant__meta">{{ $t('assistant.sentObject') }}: {{ label(turn.pageObject) }}</p>
        <p class="research-assistant__status">{{ $t('assistant.status.' + turn.answer.status) }}</p>
        <p v-if="turn.answer.summary" class="research-assistant__summary">{{ turn.answer.summary }}</p>
        <p v-for="notice in turn.answer.notices" :key="notice.code">{{ notice.text }}</p>
        <dl v-if="turn.answer.coverage" class="research-assistant__coverage">
          <template v-for="(coverage, kind) in turn.answer.coverage" :key="kind">
            <template v-if="coverage">
              <dt>{{ $t('assistant.coverage.' + kind) }}</dt>
              <dd>{{ coverage.loaded }} / {{ coverage.total ?? $t('assistant.unknown') }}<span v-if="coverage.hasMore || coverage.indexPartial">（{{ $t('assistant.incomplete') }}）</span></dd>
            </template>
          </template>
        </dl>
        <section v-for="detail in turn.answer.experimentDetails" :key="detail.experimentId" class="research-assistant__evidence">
          <h3>{{ detail.name || $t('assistant.experiment') }} #{{ detail.experimentId }}</h3>
          <p>{{ $t('assistant.globalEnvironment') }}: {{ environmentText(detail.globalEnvironment) }}</p>
        </section>
        <section v-for="(fact, factIndex) in turn.answer.facts" :key="factIndex" class="research-assistant__evidence">
          <h3>{{ fact.measureName || $t('assistant.measurement') }}: {{ display(fact.value) }} <span>{{ fact.unit || $t('assistant.missingUnit') }}</span></h3>
          <p class="research-assistant__metadata"><span>{{ $t('assistant.experiment') }} #{{ fact.experimentId }}</span><span>{{ $t('assistant.sample') }} {{ display(fact.sampleId) }}</span><span>{{ $t('assistant.record') }} {{ display(fact.recordId) }}</span></p>
          <p v-if="fact.relationshipKinds?.length">{{ fact.relationshipKinds.map(kind => $t('assistant.relationship.' + kind)).join('、') }}</p>
          <p>{{ $t('assistant.recordEnvironment') }}: {{ environmentText(fact.recordEnvironment) }}</p>
          <p>{{ $t('assistant.sources') }}: {{ fact.sourceIds?.join(', ') }}</p>
        </section>
        <ul v-if="turn.answer.sources?.length" class="research-assistant__sources">
          <li v-for="source in turn.answer.sources" :key="source.sourceId">
            <RouterLink v-if="sourceRoute(source)" :to="sourceRoute(source)">{{ source.sourceId }}：{{ source.label }}</RouterLink>
            <span v-else>{{ source.sourceId }}：{{ source.label }}</span>
          </li>
        </ul>
        <div v-if="index === state.turns.length - 1" class="research-assistant__candidates">
          <button v-for="candidate in candidates" :key="candidate.candidateId" class="gpcs-button" :disabled="busy" @click="send(candidate)">{{ candidate.name }}（{{ label(candidate) }}）<span v-if="candidate.experimentId"> {{ $t('assistant.experiment') }} #{{ candidate.experimentId }}</span></button>
        </div>
      </article>
    </div>
    <form class="research-assistant__composer" @submit.prevent="send()">
      <p role="status" aria-live="polite">{{ busy ? $t('assistant.' + state.phase) : state.error ? errorText(state.error) : '' }}</p>
      <div v-if="state.error" class="research-assistant__actions">
        <button class="gpcs-button" type="button" :disabled="busy" @click="client.retry()">{{ $t(state.retryable ? 'assistant.recover' : 'assistant.refresh') }}</button>
        <button v-if="['unauthenticated', 'forbidden'].includes(state.error)" class="gpcs-button" type="button" @click="context?.redirectToLogin()">{{ $t('assistant.login') }}</button>
        <button v-if="!state.retryable" class="gpcs-button" type="button" @click="client.reset(); client.open()">{{ $t('assistant.newConversation') }}</button>
      </div>
      <label for="assistant-question">{{ $t('assistant.question') }}</label>
      <textarea id="assistant-question" ref="input" v-model="draft" rows="3" maxlength="2000" :placeholder="$t('assistant.placeholder')" />
      <div class="research-assistant__actions"><span>{{ draft.length }} / 2000</span><button class="gpcs-button gpcs-button--primary" :disabled="busy || !state.scope?.available || state.retryable || !draft.trim()">{{ $t('assistant.send') }}</button></div>
    </form>
  </aside>
</template>
