<script setup>
import { computed } from 'vue';
import { featureColor } from '@/utils/sequenceFeatureLayout.js';

const props = defineProps({ type: { type: String, required: true } });
const color = computed(() => featureColor(props.type));
</script>

<template>
  <svg class="part-type-glyph" viewBox="0 0 160 88" aria-hidden="true" focusable="false" :style="{ color }">
    <path class="part-type-glyph__backbone" d="M 12 62 H 148" />
    <g fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
      <template v-if="type === 'Promoter'">
        <path d="M 48 62 V 28 H 110 M 100 18 L 110 28 L 100 38" />
      </template>
      <path v-else-if="type === 'RBS'" d="M 48 62 C 48 19 112 19 112 62 Z" fill="currentColor" fill-opacity=".12" />
      <path v-else-if="type === 'CDS'" d="M 32 46 H 106 L 128 62 L 106 78 H 32 Z" fill="currentColor" fill-opacity=".12" />
      <path v-else-if="type === 'Terminator'" d="M 80 62 V 26 M 54 26 H 106" />
    </g>
  </svg>
</template>

<style scoped>
.part-type-glyph { display: block; width: 144px; height: 80px; max-width: 100%; }
.part-type-glyph__backbone { fill: none; stroke: var(--color-border-default); stroke-width: 1.5; }
@media (forced-colors: active) { .part-type-glyph { color: LinkText !important; } .part-type-glyph__backbone { stroke: CanvasText; } }
</style>
