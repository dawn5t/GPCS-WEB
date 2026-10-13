<script>
import { referencePresentation } from '@/utils/safeRichText.js';

export default {
    data() {
        return {
            prefixMap: {
                'DOI': 'DOI', 
                'link': 'Web', 
                'internal': 'Internal', 
                'database': 'Database'
            }
        }
    },
    props: {
        references: { type: Array, default: () => [] }
    },
    computed: {
        referenceRows() {
            return (this.references || []).map(referencePresentation);
        },
        isZh() {
            return String(this.$i18n.locale).toLowerCase().startsWith('zh');
        },
        prefix() {
            var _this = this;
            return (function (type) {
                return Object.hasOwn(_this.prefixMap, type) ?
                       '[' + _this.$t('referenceList.types.' + _this.prefixMap[type]) + ']' : 
                       '';
            });
        }
    }
}
</script>

<template>
<ol v-if="referenceRows.length" class="list-reference reference-rows">
    <li v-for="(reference, index) in referenceRows" :key="index" :id="`reference-${index + 1}`" class="reference-row">
        <span v-if="prefix(reference.type)" class="reference-row__type">{{ prefix(reference.type) }}</span>
        <a v-if="reference.href" :href="reference.href" target="_blank" rel="noopener noreferrer" class="reference-row__title">
            {{ reference.title || reference.identifier || reference.link }}
        </a>
        <span v-else class="reference-row__title">
            {{ reference.title || reference.identifier || reference.link || (isZh ? '未提供题名或标识符' : 'No title or identifier provided') }}
        </span>
        <p v-if="reference.authors || reference.year" class="reference-row__metadata">
            <span v-if="reference.authors">{{ reference.authors }}</span>
            <span v-if="reference.year">{{ reference.year }}</span>
        </p>
        <p v-if="reference.title && reference.identifier" class="reference-row__identifier">{{ reference.identifier }}</p>
        <p v-if="reference.database" class="reference-row__identifier">{{ reference.database }}</p>
        <p v-if="!reference.href && reference.link && (reference.title || reference.identifier)" class="reference-row__identifier">{{ reference.link }}</p>
    </li>
</ol>
<p v-else class="reference-rows__empty">{{ isZh ? '暂无参考文献。' : 'No references provided.' }}</p>
</template>

<style scoped>
.reference-rows { max-width: 90ch; margin: 0; padding-left: 1.5rem; }
.reference-row { margin: 0; padding: 1rem 0 1rem .25rem; border-bottom: 1px solid var(--color-border-soft); overflow-wrap: anywhere; scroll-margin-top: 6rem; }
.reference-row:first-child { padding-top: 0; }
.reference-row:last-child { border-bottom: 0; padding-bottom: 0; }
.reference-row::marker { color: var(--color-text-secondary); font-size: .875rem; }
.reference-row__type { margin-right: .5rem; color: var(--color-text-secondary); font-size: .8125rem; }
.reference-row__title { line-height: 1.6; font-weight: 500; }
a.reference-row__title { text-decoration: underline; text-underline-offset: .2em; }
a.reference-row__title:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 3px; }
.reference-row__metadata { display: flex; flex-wrap: wrap; gap: .25rem 1rem; }
.reference-row__metadata, .reference-row__identifier { margin: .375rem 0 0; color: var(--color-text-secondary); font-size: .875rem; }
.reference-rows__empty { margin: 0; color: var(--color-text-secondary); font-size: .875rem; }
</style>
