<script setup>
import AppHeader from './components/AppHeader.vue'
import ResearchAssistant from './components/ResearchAssistant.vue'
import { ref } from 'vue'

const assistantOpen = ref(false)

function focusMain() {
  document.getElementById('main-content')?.focus()
}
</script>

<template>
  <div class="gpcs-app" :class="{ 'gpcs-app--assistant': assistantOpen }">
    <a class="gpcs-skip-link" href="#main-content" @click="focusMain">{{ $t('navigation.Skip to content') }}</a>
    <AppHeader :assistant-open="assistantOpen" @open-assistant="assistantOpen = true" />
    <main id="main-content" class="gpcs-app-main" tabindex="-1">
      <RouterView v-slot="{ Component }">
        <KeepAlive include="PartCatalog"><component :is="Component" /></KeepAlive>
      </RouterView>
    </main>
    <ResearchAssistant :open="assistantOpen" @close="assistantOpen = false" />
  </div>
</template>
