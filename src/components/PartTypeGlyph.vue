<script setup>
defineProps({ type: { type: String, required: true } });
// Redrawn from SBOL Visual's recommended glyph shapes on a common canvas.
// https://sbolstandard.org/visual-glyphs/
// These are standalone category symbols, not a sequence or assembly diagram.
const paths = {
  Promoter: 'M17 50V24H47M37 14L47 24L37 34',
  RBS: 'M16 46H48V36C48 12 16 12 16 36Z',
  CDS: 'M12 18H38L52 32L38 46H12Z',
  Terminator: 'M16 16H48M32 16V48',
};
</script>

<template>
  <svg class="part-type-glyph" viewBox="0 0 64 64" aria-hidden="true" focusable="false"
       fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
    <path :d="paths[type]" />
  </svg>
</template>

<style scoped>
.part-type-glyph { display: block; width: 64px; height: 64px; max-width: 100%; color: var(--color-text-primary, #1f2933); }
@media (forced-colors: active) { .part-type-glyph { color: LinkText; } }
</style>
