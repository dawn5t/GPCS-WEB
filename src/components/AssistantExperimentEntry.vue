<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AssistantExperimentDraft from './AssistantExperimentDraft.vue'
import AssistantExperimentReferences from './AssistantExperimentReferences.vue'
import SingleFileInput from './SingleFileInput.vue'

const props = defineProps({ upload: Object, drafts: Object, enabledKinds: { type: Array, default: () => [] }, contextKey: String })
const emit = defineEmits(['quick-submit', 'quick-recover', 'quick-new', 'draft-create', 'draft-recover', 'draft-new', 'draft-edit', 'draft-suggest', 'draft-confirm', 'draft-recheck', 'select-reference'])
const { t, te } = useI18n()
const file = ref(null)
const quickAllowsDraft = computed(() => !props.upload.requestId || props.upload.status === 'blocked')
const draftAllowsQuick = computed(() => !props.drafts.draftId)
const canQuickSubmit = computed(() => draftAllowsQuick.value && (!props.upload.requestId || props.upload.canResubmit))
const canCreateDraft = computed(() => props.drafts.available && quickAllowsDraft.value && (!props.drafts.draftId || props.drafts.canRetryCreate))
const busy = computed(() => props.upload.busy || !!props.drafts.busy)
const uploadErrorText = code => te('assistant.upload.errors.' + code) ? t('assistant.upload.errors.' + code) : t('assistant.upload.errors.status_unavailable')
const draftErrorText = code => te('assistant.experimentDraft.errors.' + code) ? t('assistant.experimentDraft.errors.' + code) : uploadErrorText(code)

watch(() => props.drafts.draft?.draftId, id => { if (id) file.value = null })

function quickSubmit() {
  if (!busy.value && canQuickSubmit.value && file.value) emit('quick-submit', file.value)
}

function createDraft() {
  if (!busy.value && canCreateDraft.value && file.value) emit('draft-create', file.value)
}
</script>

<template>
  <section id="assistant-experiment-upload" class="research-assistant__upload" aria-labelledby="assistant-experiment-title">
    <h3 id="assistant-experiment-title">{{ $t('assistant.upload.title') }}</h3>
    <p v-if="upload.targetLabel" class="research-assistant__meta">{{ $t('assistant.upload.target', { name: upload.targetLabel }) }}</p>
    <form v-if="canQuickSubmit || canCreateDraft" novalidate @submit.prevent="quickSubmit">
      <label for="assistant-experiment-file">{{ $t('assistant.upload.file') }}</label>
      <SingleFileInput id="assistant-experiment-file" accept=".csv,.xlsx" :filename="file?.name"
        :disabled="busy" @change="file = $event.target.files[0] || null" />
      <div class="research-assistant__upload-actions">
        <button v-if="canQuickSubmit" data-testid="experiment-quick-submit" class="gpcs-button gpcs-button--primary" :disabled="busy || !file">{{ $t(upload.canResubmit ? 'assistant.upload.resubmit' : 'assistant.upload.submit') }}</button>
        <button v-if="canCreateDraft" data-testid="experiment-open-draft" class="gpcs-button" type="button" :disabled="busy || !file" @click="createDraft">{{ $t('assistant.experimentDraft.open') }}</button>
      </div>
    </form>
    <div v-if="upload.requestId || upload.error" class="research-assistant__upload-result">
      <h4 v-if="drafts.available">{{ $t('assistant.experimentDraft.quickResult') }}</h4>
      <div role="status">
        <p v-if="upload.busy">{{ $t('assistant.upload.checking') }}</p>
        <p v-else-if="upload.status">{{ $t('assistant.upload.status.' + upload.status) }}</p>
        <p v-if="upload.experimentId">{{ $t('assistant.upload.experimentId', { id: upload.experimentId }) }}</p>
        <p v-if="upload.error">{{ uploadErrorText(upload.error) }}</p>
      </div>
      <div v-if="upload.requestId" class="research-assistant__upload-actions">
        <a v-if="upload.reportUrl" data-testid="experiment-upload-report" class="gpcs-button" :href="upload.reportUrl" target="_blank" rel="noopener noreferrer">{{ $t('assistant.upload.report') }}</a>
        <button data-testid="experiment-upload-recover" class="gpcs-button gpcs-button--quiet" type="button" :disabled="busy" @click="emit('quick-recover')">{{ $t('assistant.upload.refresh') }}</button>
        <button v-if="upload.canStartNew && draftAllowsQuick && !drafts.busy" class="gpcs-button gpcs-button--quiet" type="button" :disabled="busy" @click="file = null; emit('quick-new')">{{ $t('assistant.upload.startNew') }}</button>
      </div>
    </div>
    <template v-if="drafts.available">
      <div v-if="drafts.draftId || drafts.error" class="research-assistant__upload-result">
        <h4>{{ $t('assistant.experimentDraft.title') }}</h4>
        <div role="status">
          <p v-if="drafts.busy">{{ $t('assistant.experimentDraft.busy.' + drafts.busy) }}</p>
          <p v-if="drafts.error">{{ draftErrorText(drafts.error) }}</p>
        </div>
        <button v-if="drafts.draftId && !drafts.draft" data-testid="experiment-draft-recover" class="gpcs-button gpcs-button--quiet" type="button" :disabled="busy" @click="emit('draft-recover')">{{ $t('assistant.experimentDraft.recover') }}</button>
        <AssistantExperimentDraft v-if="drafts.draft" :state="drafts" :busy="busy" :confirm-blocked="!quickAllowsDraft"
          @edit="(version, fields) => emit('draft-edit', version, fields)" @suggest="(version, instruction) => emit('draft-suggest', version, instruction)"
          @confirm="emit('draft-confirm', $event)" @recover="emit('draft-recover')" @recheck="emit('draft-recheck', $event)" @new="emit('draft-new')">
          <template #references="{ disabled }">
            <AssistantExperimentReferences :missing="drafts.draft.missingReferences" :linked="drafts.draft.linkedReferences"
              :enabled-kinds="enabledKinds" :disabled="disabled" :context-key="contextKey" @select="emit('select-reference', $event)" />
          </template>
        </AssistantExperimentDraft>
      </div>
    </template>
  </section>
</template>
