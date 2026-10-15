<script setup>
defineProps({ loading: Boolean, loadError: String, status: String, statusKind: String, errors: { type: Array, default: () => [] }, busy: Boolean, readbackError: String, readbackLoading: Boolean });
defineEmits(['retry', 'focus-error', 'retry-readback']);
</script>
<template>
    <div class="object-form-feedback" aria-live="polite" aria-atomic="true" v-if="loading || loadError || status || errors.length || readbackError || readbackLoading">
        <p v-if="loading" role="status">{{ String($i18n.locale).startsWith('zh') ? '正在加载表单…' : 'Loading form…' }}</p>
        <div v-if="loadError" role="alert">
            <p>{{ loadError }}</p>
            <button type="button" :disabled="loading || busy" @click="$emit('retry')">{{ String($i18n.locale).startsWith('zh') ? '重试加载' : 'Retry loading' }}</button>
        </div>
        <p v-if="status" :role="statusKind === 'error' ? 'alert' : 'status'">{{ status }}</p>
        <ul v-if="errors.length" class="object-form-errors">
            <li v-for="error in errors" :key="error.target"><a :href="'#' + error.target" @click.prevent="$emit('focus-error', error.target)">{{ error.label }}</a></li>
        </ul>
        <div v-if="readbackError" role="alert">
            <p>{{ readbackError }}</p>
            <button type="button" :disabled="readbackLoading || busy" @click="$emit('retry-readback')">{{ String($i18n.locale).startsWith('zh') ? '重试读取已保存记录' : 'Retry reading saved record' }}</button>
        </div>
        <p v-if="readbackLoading" role="status">{{ String($i18n.locale).startsWith('zh') ? '正在读取已保存记录…' : 'Reading saved record…' }}</p>
    </div>
</template>
