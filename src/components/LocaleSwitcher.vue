<template>
<div class="dropdown">
    <span><a href="#">{{ $t('navigation.Language') }}</a></span>
    <ul class="dropdown-menu">
        <li @click="changeLocale('zh')"><a href="#">中文</a></li>
        <li @click="changeLocale('en')"><a href="#">English</a></li>
    </ul>
</div>
</template>

<script>
import '/src/assets/LocaleSwitcher.css';

export default {
    methods: {
        changeLocale(locale) {
            this.$i18n.locale = locale;
        }
    }
}
</script>
