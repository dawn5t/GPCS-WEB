<script setup>
defineProps({ type: { type: String, required: true } });
// Original monochrome v1 artwork from the reviewed illustration set.
const paths = {
  Promoter: 'M25 74V40C25 29 33 22 44 22H58V12L80 29L58 46V35H44C40 35 38 38 38 42V74Z',
  RBS: 'M18 69V55C18 35 30 22 48 22C66 22 78 35 78 55V69H64V55C64 43 58 36 48 36C38 36 32 43 32 55V69Z',
  CDS: 'M17 37H55V29L78 48L55 67V59H17Z',
  Terminator: 'M18 24H78V38H55V73H41V38H18Z',
};
</script>

<template>
  <svg class="part-type-glyph" viewBox="0 0 96 96" aria-hidden="true" focusable="false" fill="currentColor">
    <path :d="paths[type]" />
  </svg>
</template>

<style scoped>
.part-type-glyph { display: block; width: 88px; height: 88px; max-width: 100%; color: var(--color-text-primary, #1f2933); }
@media (forced-colors: active) { .part-type-glyph { color: LinkText; } }
</style>
