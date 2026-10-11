<script setup>
defineProps({
  title: { type: String, required: true },
  eyebrow: { type: String, default: '' },
  description: { type: String, default: '' },
})
</script>

<template>
  <header class="gpcs-page-header">
    <div class="gpcs-page-header__identity">
      <p v-if="eyebrow" class="gpcs-page-header__eyebrow">{{ eyebrow }}</p>
      <h1 class="gpcs-page-header__title">{{ title }}</h1>
      <p v-if="description" class="gpcs-page-header__description">{{ description }}</p>
      <div v-if="$slots.default" class="gpcs-page-header__content"><slot /></div>
    </div>
    <div v-if="$slots.actions" class="gpcs-page-header__actions"><slot name="actions" /></div>
  </header>
</template>
