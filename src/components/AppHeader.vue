<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import LocaleSwitcher from './LocaleSwitcher.vue'
import logo from '../assets/brand/gpcs-logo.svg'
import '../assets/AppHeader.css'

defineProps({ assistantOpen: Boolean })
const emit = defineEmits(['open-assistant'])

const route = useRoute()
const mobileQuery = window.matchMedia('(max-width: 1080px)')
const isMobile = ref(mobileQuery.matches)
const menuOpen = ref(false)
const toolsOpen = ref(false)
const menuTrigger = ref(null)
const toolsTrigger = ref(null)
const toolsContainer = ref(null)
const navigation = ref(null)

const coreLinks = [
  { section: 'home', to: '/', label: 'navigation.Home' },
  { section: 'part', to: '/part', label: 'navigation.Parts' },
  { section: 'context', to: '/context', label: 'navigation.Contexts' },
  { section: 'experiment', to: '/experiment', label: 'navigation.Experiments' },
  { section: 'method', to: '/method', label: 'navigation.Methods' },
]
const toolLinks = [
  { section: 'search', to: '/search', label: 'home.Advanced Search' },
  { section: 'export', to: '/export', label: 'navigation.Data export' },
  { section: 'calibrate', to: '/calibrate/part/', label: 'navigation.Calibrate' },
]
const activeSection = computed(() => {
  const segments = route.path.split('/').filter(Boolean)
  if (!segments.length) return 'home'
  return ['upload', 'update'].includes(segments[0]) ? segments[1] : segments[0]
})
const toolsActive = computed(() => toolLinks.some(link => link.section === activeSection.value))

function closeMenus() {
  menuOpen.value = false
  toolsOpen.value = false
}

function onNavigationClick(event) {
  // Leave modified clicks to the browser (for example, opening a new tab).
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  closeMenus()
  nextTick(() => document.getElementById('main-content')?.focus({ preventScroll: true }))
}

async function toggleMenu() {
  menuOpen.value = !menuOpen.value
  toolsOpen.value = false
  if (menuOpen.value) {
    await nextTick()
    navigation.value?.querySelector('a')?.focus()
  }
}

function onEscape(event) {
  if (toolsOpen.value) {
    toolsOpen.value = false
    toolsTrigger.value?.focus()
  } else if (menuOpen.value) {
    menuOpen.value = false
    menuTrigger.value?.focus()
  } else return
  event.preventDefault()
  event.stopPropagation()
}

function onOutsidePointer(event) {
  if (!toolsContainer.value?.contains(event.target)) toolsOpen.value = false
}

function onToolsFocusOut(event) {
  if (!toolsContainer.value?.contains(event.relatedTarget)) toolsOpen.value = false
}

function onBreakpointChange(event) {
  const focusedInNavigation = navigation.value?.contains(document.activeElement)
  isMobile.value = event.matches
  closeMenus()
  if (event.matches && focusedInNavigation) nextTick(() => menuTrigger.value?.focus())
}

watch(() => route.fullPath, closeMenus)
onMounted(() => {
  mobileQuery.addEventListener('change', onBreakpointChange)
  document.addEventListener('pointerdown', onOutsidePointer)
})
onBeforeUnmount(() => {
  mobileQuery.removeEventListener('change', onBreakpointChange)
  document.removeEventListener('pointerdown', onOutsidePointer)
})
</script>

<template>
  <header class="gpcs-header" @keydown.esc="onEscape">
    <div class="gpcs-header__inner">
      <RouterLink to="/" class="gpcs-header__brand" :aria-label="$t('navigation.Go to home')" @click="onNavigationClick">
        <img :src="logo" alt="" width="149" height="32" />
      </RouterLink>
      <nav
        id="gpcs-main-navigation"
        ref="navigation"
        v-show="!isMobile || menuOpen"
        class="gpcs-header__nav"
        :aria-label="$t('navigation.Main navigation')"
      >
        <ul class="gpcs-header__links">
          <li v-for="link in coreLinks" :key="link.section">
            <RouterLink
              :to="link.to"
              class="gpcs-header__link"
              :class="{ 'is-current': activeSection === link.section }"
              :aria-current="activeSection === link.section ? 'page' : undefined"
              @click="onNavigationClick"
            >{{ $t(link.label) }}</RouterLink>
          </li>
          <li ref="toolsContainer" class="gpcs-header__tools" @focusout="onToolsFocusOut">
            <button
              ref="toolsTrigger"
              type="button"
              class="gpcs-button gpcs-button--quiet gpcs-header__tools-toggle"
              :class="{ 'is-current': toolsActive }"
              :aria-expanded="toolsOpen"
              aria-controls="gpcs-tools-navigation"
              @click="toolsOpen = !toolsOpen"
            >
              {{ $t('navigation.Tools') }}
              <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="m3 4.5 3 3 3-3" stroke="currentColor" stroke-width="1.5" /></svg>
            </button>
            <ul id="gpcs-tools-navigation" v-show="toolsOpen" class="gpcs-header__tools-list">
              <li v-for="link in toolLinks" :key="link.section">
                <RouterLink
                  :to="link.to"
                  class="gpcs-header__tool-link"
                  :aria-current="activeSection === link.section ? 'page' : undefined"
                  @click="onNavigationClick"
                >{{ $t(link.label) }}</RouterLink>
              </li>
            </ul>
          </li>
        </ul>
      </nav>
      <div class="gpcs-header__actions">
        <button type="button" class="gpcs-button gpcs-button--quiet" :aria-expanded="assistantOpen" aria-controls="research-assistant" @click="closeMenus(); emit('open-assistant')">{{ $t('assistant.title') }}</button>
        <LocaleSwitcher />
        <button
          ref="menuTrigger"
          v-show="isMobile"
          type="button"
          class="gpcs-button gpcs-button--quiet gpcs-header__menu-toggle"
          :aria-label="$t('navigation.Toggle navigation')"
          :aria-expanded="menuOpen"
          aria-controls="gpcs-main-navigation"
          @click="toggleMenu"
        >
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none">
            <path v-if="menuOpen" d="m5 5 10 10M15 5 5 15" stroke="currentColor" stroke-width="1.5" />
            <path v-else d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" stroke-width="1.5" />
          </svg>
        </button>
      </div>
    </div>
  </header>
</template>
