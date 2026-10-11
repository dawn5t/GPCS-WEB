<script setup>
defineProps({
  kind: {
    type: String,
    default: 'empty',
    validator: (value) => ['empty', 'warning', 'error', 'partial'].includes(value),
  },
  title: { type: String, default: '' },
})
</script>

<template>
  <section
    class="gpcs-status-note"
    :class="`gpcs-status-note--${kind}`"
    :role="kind === 'error' ? 'alert' : 'status'"
    aria-atomic="true"
  >
    <p class="gpcs-status-note__title">{{ title || $t(`ui.status.${kind}`) }}</p>
    <div v-if="$slots.default" class="gpcs-status-note__content"><slot /></div>
    <div v-if="$slots.actions" class="gpcs-status-note__actions"><slot name="actions" /></div>
  </section>
</template>
