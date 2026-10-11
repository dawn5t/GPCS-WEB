<script setup>
import { watch } from 'vue'
import { useI18n } from 'vue-i18n'
import '../assets/LocaleSwitcher.css'

const { locale } = useI18n({ useScope: 'global' })
watch(locale, value => {
  document.documentElement.lang = value === 'zh' ? 'zh-CN' : 'en'
}, { immediate: true })
</script>

<template>
  <label class="gpcs-locale">
    <span class="gpcs-locale__label">{{ $t('navigation.Language') }}</span>
    <select v-model="locale" class="gpcs-locale__select">
      <option value="zh" lang="zh-CN">中文</option>
      <option value="en" lang="en">English</option>
    </select>
  </label>
</template>
