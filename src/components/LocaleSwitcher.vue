<template>
<div class="dropdown">
    <button type="button" class="dropdown-trigger">
        {{ $t('navigation.Language') }}
    </button>
    <ul class="dropdown-menu">
        <li><button type="button" @click="changeLocale('zh')">中文</button></li>
        <li><button type="button" @click="changeLocale('en')">English</button></li>
    </ul>
</div>
</template>

<script>
import '/src/assets/LocaleSwitcher.css';

export default {
    methods: {
        changeLocale(locale) {
            this.$i18n.locale = locale;
            document.activeElement?.blur?.();
        }
    }
}
</script>
