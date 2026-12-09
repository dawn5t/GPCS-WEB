<template>
    <article class="gpcs-part-row" @click="openDetail">
        <label class="gpcs-part-row__selection">
            <input
                type="checkbox"
                :checked="selected"
                :aria-label="$t('partSelectionExport.Select Part', { name: displayName })"
                @change="$emit('select', part.ID, $event.target.checked)" />
        </label>
        <div class="gpcs-part-row__content">
            <header class="gpcs-part-row__header">
                <RouterLink class="gpcs-part-row__name" :to="partRoute">{{ displayName }}</RouterLink>
                <code v-if="sequencePreview" class="gpcs-part-row__sequence" :title="sequencePreview">{{ sequencePreview }}</code>
                <RouterLink class="gpcs-part-row__details" :to="partRoute">{{ $t('part.View details') }}</RouterLink>
            </header>
            <dl class="gpcs-part-row__parameters">
                <div><dt>{{ copy.type }}</dt><dd>{{ displayFunctionality || copy.missing }}</dd></div>
                <div><dt>{{ $t('part.ID') }}</dt><dd>{{ part.ID }}</dd></div>
                <div><dt>{{ copy.length }}</dt><dd>{{ hasSequence ? $t('part.Sequence length', { count: part.sequence.length }) : copy.missing }}</dd></div>
                <div><dt>{{ copy.strength }}</dt><dd class="gpcs-part-row__strength" :title="strengthTitle">{{ strengthText }}</dd></div>
                <div><dt>{{ copy.host }}</dt><dd>{{ display(strength.measurement?.strain) }}</dd></div>
                <div><dt>{{ copy.conditions }}</dt><dd>
                    <template v-if="conditions.length">
                        <span v-for="(condition, index) in conditions" :key="index" class="gpcs-part-row__condition">{{ conditionText(condition) }}</span>
                    </template>
                    <template v-else>{{ copy.missing }}</template>
                </dd></div>
            </dl>
        </div>
    </article>
</template>

<script>
import { RouterLink } from 'vue-router';
import { catalogStrength } from '@/utils/partCatalogSummary.js';
import { conditionCanonicalKey, formatStrengthNumber, standardConditionLabel } from '@/utils/partStrength.js';
import '@/assets/PartCatalogRow.css';

export default {
    components: { RouterLink },
    props: {
        part: { type: Object, required: true },
        selected: { type: Boolean, default: false },
    },
    emits: ['select'],
    computed: {
        copy() {
            return String(this.$i18n.locale).toLowerCase().startsWith('zh') ? {
                type: '类型', length: '长度', strength: '默认强度', host: '宿主', conditions: '培养条件',
                missing: '未提供', noStrength: '暂无测量', unavailable: '默认条件待确认',
                seeDetail: '详情中查看', medium: '培养基', time: '时间', temperature: '温度',
            } : {
                type: 'Type', length: 'Length', strength: 'Default strength', host: 'Host', conditions: 'Culture conditions',
                missing: 'Not provided', noStrength: 'No measurement', unavailable: 'Default needs review',
                seeDetail: 'See details', medium: 'Medium', time: 'Time', temperature: 'Temperature',
            };
        },
        strength() { return catalogStrength(this.part); },
        formattedStrength() {
            return formatStrengthNumber(this.strength.measurement?.value);
        },
        strengthText() {
            const measurement = this.strength.measurement;
            if (measurement) {
                const valueText = this.formattedStrength.display || String(measurement.value);
                return `${valueText}${measurement.unit ? ` ${measurement.unit}` : ''}`;
            }
            if (this.strength.reason === 'no-valid-measurements') return this.copy.noStrength;
            if (this.strength.reason === 'summary-unavailable') return this.copy.seeDetail;
            return this.copy.unavailable;
        },
        strengthTitle() {
            return this.formattedStrength.showRawTitle
                ? this.$t('sampleStatistics.rawValueTooltip', { value: this.formattedStrength.raw })
                : undefined;
        },
        conditions() {
            return this.strength.measurement?.conditions.filter(entry => conditionCanonicalKey(entry?.name) !== 'strain') || [];
        },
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
    methods: {
        display(value) {
            if (value === null || value === undefined || value === '') return this.copy.missing;
            return typeof value === 'object' ? JSON.stringify(value) : String(value);
        },
        conditionText(condition) {
            return `${standardConditionLabel(condition?.name, this.$i18n.locale, this.copy.conditions)}: ${this.display(condition?.value)}${condition?.unit ? ` ${condition.unit}` : ''}`;
        },
        openDetail(event) {
            if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            if (event.target.closest('a, button, input, label, code, dt, dd, [contenteditable]')) return;
            if (window.getSelection()?.toString()) return;
            this.$router.push(this.partRoute);
        },
    },
};
</script>
