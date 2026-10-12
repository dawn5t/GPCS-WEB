<template>
    <article class="gpcs-part-row">
        <label class="gpcs-part-row__selection">
            <input
                type="checkbox"
                :checked="selected"
                :aria-label="$t('partSelectionExport.Select Part', { name: displayName })"
                @change="$emit('select', part.ID, $event.target.checked)" />
        </label>
        <div class="gpcs-part-row__content">
            <RouterLink class="gpcs-part-row__name" :to="partRoute">
                {{ displayName }}
            </RouterLink>
            <div class="gpcs-part-row__metadata">
                <span v-if="displayFunctionality">{{ displayFunctionality }}</span>
                <span>{{ $t('part.ID') }} {{ part.ID }}</span>
                <span v-if="hasSequence">{{ $t('part.Sequence length', { count: part.sequence.length }) }}</span>
            </div>
            <div v-if="sequencePreview" class="gpcs-part-row__sequence">
                <span class="gpcs-part-row__sequence-label">{{ $t('part.Sequence preview') }}</span>
                <code>{{ sequencePreview }}</code>
            </div>
        </div>
        <RouterLink class="gpcs-part-row__details" :to="partRoute">
            {{ $t('part.View details') }}
        </RouterLink>
    </article>
</template>

<script>
import { RouterLink } from 'vue-router';
import '@/assets/PartCatalogRow.css';

export default {
    components: { RouterLink },
    props: {
        part: { type: Object, required: true },
        selected: { type: Boolean, default: false },
    },
    emits: ['select'],
    computed: {
        displayName() {
            return typeof this.part.name === 'string' && this.part.name.trim()
                ? this.part.name
                : String(this.part.ID);
        },
        partRoute() {
            return { name: 'part', params: { ID: this.part.ID } };
        },
        displayFunctionality() {
            const functionality = this.part.functionality;
            if (typeof functionality !== 'string' || !functionality.trim()) return '';
            const key = `part.functionalities.${functionality}`;
            return this.$te(key) ? this.$t(key) : functionality;
        },
        hasSequence() {
            return typeof this.part.sequence === 'string';
        },
        sequencePreview() {
            if (!this.hasSequence) return '';
            return this.part.sequence.slice(0, 80) + (this.part.sequence.length > 80 ? '…' : '');
        },
    },
};
</script>
