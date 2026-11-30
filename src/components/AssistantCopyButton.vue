<script setup>
import { onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'

defineProps({ label: { type: String, required: true }, copied: Boolean })
defineEmits(['copy'])
defineOptions({ inheritAttrs: false })
const { t } = useI18n()
const button = ref(null)
const hint = ref(null)

function positionHint() {
  const rect = button.value?.getBoundingClientRect()
  const container = button.value?.closest('.research-assistant__body')?.getBoundingClientRect()
  if (!rect || rect.bottom < (container?.top ?? 0) || rect.top > (container?.bottom ?? innerHeight)) { hideHint(); return }
  hint.value = { right: `${Math.max(8, innerWidth - rect.right)}px`, top: `${rect.bottom + 36 > innerHeight ? Math.max(8, rect.top - 32) : rect.bottom + 4}px` }
}
function showHint() {
  positionHint()
  window.addEventListener('scroll', positionHint, true)
  window.addEventListener('resize', positionHint)
}
function hideHint() {
  hint.value = null
  window.removeEventListener('scroll', positionHint, true)
  window.removeEventListener('resize', positionHint)
}
onBeforeUnmount(hideHint)
</script>

<template>
  <button ref="button" v-bind="$attrs" class="gpcs-button gpcs-button--quiet research-assistant__copy" type="button"
    :aria-label="copied ? t('assistant.copied') : label" :data-copied="copied"
    @click="$emit('copy')" @pointerenter="showHint" @pointerleave="hideHint" @focus="showHint" @blur="hideHint">
    <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
      <path v-if="copied" d="m5 12 4 4L19 6" />
      <g v-else><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></g>
    </svg>
  </button>
  <Teleport to="body">
    <span v-if="hint" class="research-assistant__copy-tooltip" :style="hint" role="tooltip" aria-hidden="true">{{ copied ? t('assistant.copied') : label }}</span>
  </Teleport>
</template>
