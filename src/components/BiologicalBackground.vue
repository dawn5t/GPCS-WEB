<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { renderSafeNote } from '@/utils/safeRichText.js';

const props = defineProps({ note: { type: String, default: '' } });
const { locale } = useI18n();
const isZh = computed(() => String(locale.value).toLowerCase().startsWith('zh'));
const html = computed(() => renderSafeNote(props.note));
</script>

<template>
    <div class="biological-background">
        <div v-if="html" class="biological-background__content" v-html="html"></div>
        <p v-else class="biological-background__empty">
            {{ isZh ? '暂无生物背景说明。' : 'No biological background provided.' }}
        </p>
    </div>
</template>

<style scoped>
.biological-background { min-width: 0; max-width: 100%; line-height: 1.8; overflow-wrap: anywhere; }
.biological-background__content { max-width: 80ch; }
.biological-background :deep(:first-child) { margin-top: 0; }
.biological-background :deep(:last-child) { margin-bottom: 0; }
.biological-background :deep(p), .biological-background :deep(ul), .biological-background :deep(ol) { margin: 0 0 1em; }
.biological-background :deep(ul), .biological-background :deep(ol) { padding-left: 1.5em; }
.biological-background :deep(h3), .biological-background :deep(h4), .biological-background :deep(h5), .biological-background :deep(h6) { margin: 1.5em 0 .5em; line-height: 1.4; font-weight: 600; }
.biological-background :deep(h3) { font-size: 1.125rem; }
.biological-background :deep(h4), .biological-background :deep(h5), .biological-background :deep(h6) { font-size: 1rem; }
.biological-background :deep(a[href]) { text-decoration: underline; text-underline-offset: .2em; }
.biological-background :deep(a:focus-visible) { outline: 2px solid var(--color-focus); outline-offset: 3px; }
.biological-background :deep(img) { display: block; max-width: 100%; max-height: 24rem; width: auto; height: auto; object-fit: contain; margin: 1em 0; }
.biological-background :deep(figure) { max-width: 100%; margin: 1em 0; }
.biological-background :deep(figcaption), .biological-background :deep(caption) { color: var(--color-text-secondary); font-size: .875rem; text-align: left; }
.biological-background :deep(pre) { max-width: 100%; overflow-x: auto; padding: 1rem; border: 1px solid var(--color-border-soft); white-space: pre; }
.biological-background :deep(code) { font-family: monospace; font-size: .9em; }
.biological-background :deep(table) { display: block; max-width: 100%; overflow-x: auto; border-collapse: collapse; margin: 1em 0; }
.biological-background :deep(th), .biological-background :deep(td) { padding: .5em .75em; border: 1px solid var(--color-border-soft); text-align: left; }
.biological-background :deep(blockquote) { margin: 1em 0; padding-left: 1em; border-left: 2px solid var(--color-border-soft); color: var(--color-text-secondary); }
.biological-background__empty { margin: 0; color: var(--color-text-secondary); font-size: .875rem; }
</style>
