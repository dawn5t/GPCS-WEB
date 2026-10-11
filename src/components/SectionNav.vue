<script setup>
defineProps({
  items: { type: Array, required: true },
  activeId: { type: String, default: '' },
})
defineEmits(['select'])
</script>

<template>
  <nav class="gpcs-section-nav" :aria-label="$t('ui.Section navigation')">
    <ul class="gpcs-section-nav__list">
      <li v-for="item in items" :key="item.id" class="gpcs-section-nav__item">
        <a
          class="gpcs-section-nav__link"
          :href="`#${encodeURIComponent(item.id)}`"
          :aria-current="activeId && activeId === item.id ? 'location' : undefined"
          @click="$emit('select', item.id)"
        >{{ item.label }}</a>
      </li>
    </ul>
  </nav>
</template>
