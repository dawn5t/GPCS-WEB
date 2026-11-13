<script setup>
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { assistantFieldActions } from '../utils/assistantFields.js'
import CalibrationPreview from './CalibrationPreview.vue'
import PartOriginalFiles from './PartOriginalFiles.vue'

const props = defineProps({ answer: { type: Object, required: true }, contextKey: { type: String, default: '' } })
const actions = computed(() => assistantFieldActions(props.answer))
const preview = ref(null)
const selected = ref(null)
let selection = 0
async function showCalibration(id) {
  preview.value?.hide()
  // A new instance reads current permission every time instead of reusing tooltip data.
  const token = ++selection
  selected.value = { id, token }
  await nextTick()
  if (selected.value?.token === token) preview.value?.show(id, 0, 0)
}
onBeforeUnmount(() => { selected.value = null; preview.value?.hide() })
</script>

<template>
  <div class="research-assistant__field-actions">
    <button v-for="calibration in actions.calibrations" :key="calibration.id" class="gpcs-button gpcs-button--quiet" type="button" data-assistant-action="calibration" @click="showCalibration(calibration.id)">{{ $t('assistant.viewCalibration') }} {{ calibration.label }}</button>
    <CalibrationPreview v-if="selected" :key="selected.token" ref="preview" :context-key="contextKey" data-assistant-calibration style="position: static; max-width: none" />
    <details v-if="actions.originals" data-assistant-originals>
      <summary>{{ $t('assistant.originalDownloads') }}</summary>
      <PartOriginalFiles :part-i-d="actions.originals.partId" :source-files="actions.originals.files" />
    </details>
  </div>
</template>
