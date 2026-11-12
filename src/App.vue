<script setup>
import AppHeader from './components/AppHeader.vue'

function focusMain() {
  document.getElementById('main-content')?.focus()
}
</script>

<template>
  <div class="gpcs-app">
    <a class="gpcs-skip-link" href="#main-content" @click="focusMain">{{ $t('navigation.Skip to content') }}</a>
    <AppHeader />
    <main id="main-content" class="gpcs-app-main" tabindex="-1">
      <RouterView v-slot="{ Component }">
        <KeepAlive include="PartCatalog,ContextCatalog,ExperimentCatalog,MethodCatalog"><component :is="Component" /></KeepAlive>
      </RouterView>
    </main>
  </div>
</template>
