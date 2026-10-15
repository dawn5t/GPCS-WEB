<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { toDisplayRange } from '@/utils/sequenceFeatures.js';

const props = defineProps({ feature: { type: Object, default: null } });
defineEmits(['copy-reference', 'copy-feature', 'clear']);
const { locale } = useI18n();
const copy = computed(() => locale.value === 'zh' ? {
    selected: '已选标注', unnamed: '未命名标注', clear: '取消选择', type: '类型', strand: '方向',
    forward: '正链（5′ → 3′）', reverse: '负链（反向互补）', unknown: '方向未知',
    coordinates: '位置（1 起始，含首尾）', rawCoordinates: '原始坐标（尚未确认）', length: '标注长度',
    source: '来源', modern: '特征标注', legacy: '历史区域标注', provenance: '来源记录', status: '原始状态',
    verified: '坐标约定已声明', unverified: '坐标约定未确认', invalid: '暂不支持精确定位',
    reference: '复制参考方向序列', feature: '复制标注方向序列',
    joined: '多段标注按参考坐标递增顺序拼接，负链取拼接结果的反向互补。',
    unknownNote: '方向未知，仅可复制参考方向序列。',
    diagnostics: {
        'source-status-unverified': '原始记录标记为未确认、无效或已过期，暂不进行精确定位或片段复制。',
        'unsupported-feature-version': '暂不支持此标注格式版本。',
        'sequence-hash-mismatch': '此标注对应的序列与当前序列不同，暂不进行定位或片段复制。',
        'coordinate-system-unverified': '数据未声明坐标约定，仅展示原始记录；不进行精确定位或片段复制。',
        'invalid-range': '坐标必须是序列范围内的整数，且终点大于起点。',
        'unsupported-compound-order': '分段重叠或顺序不明确，暂不进行精确定位或片段复制。',
        'non-iupac-sequence': '序列含非 IUPAC DNA 字符，原文已保留；暂不进行精确定位或片段复制。',
        'duplicate-id': '来源中存在重复标识，已为此记录分配独立选择标识。',
    },
} : {
    selected: 'Selected annotation', unnamed: 'Unnamed annotation', clear: 'Clear selection', type: 'Type', strand: 'Direction',
    forward: 'Forward strand (5′ → 3′)', reverse: 'Reverse strand (reverse complement)', unknown: 'Unknown strand',
    coordinates: 'Position (1-based, inclusive)', rawCoordinates: 'Raw coordinates (unverified)', length: 'Feature length',
    source: 'Source', modern: 'Feature annotation', legacy: 'Historical region annotation', provenance: 'Provenance', status: 'Original status',
    verified: 'Coordinate convention declared', unverified: 'Coordinate convention unverified', invalid: 'Exact mapping unavailable',
    reference: 'Copy reference sequence', feature: 'Copy feature-direction sequence',
    joined: 'Segments are joined in ascending reference order; reverse-strand copies use the reverse complement of that join.',
    unknownNote: 'Strand is unknown. Only reference-direction copying is available.',
    diagnostics: {
        'source-status-unverified': 'The source marks this record unverified, invalid or stale. Exact mapping and fragment copying are unavailable.',
        'unsupported-feature-version': 'This annotation format version is not supported.',
        'sequence-hash-mismatch': 'This annotation belongs to a different sequence. Mapping and fragment copying are unavailable.',
        'coordinate-system-unverified': 'No coordinate convention was declared. Raw records are shown without exact mapping or fragment copying.',
        'invalid-range': 'Coordinates must be integers within the sequence, with the end greater than the start.',
        'unsupported-compound-order': 'Segments overlap or their order is ambiguous. Exact mapping and fragment copying are unavailable.',
        'non-iupac-sequence': 'The sequence contains non-IUPAC DNA characters. Its original text is retained; exact mapping and fragment copying are unavailable.',
        'duplicate-id': 'The source repeats an identifier. This record has an independent selection identifier.',
    },
});
const ranges = computed(() => props.feature?.segments.map(segment => {
    if (!props.feature.mappable) return `start: ${String(segment.start ?? '—')}, stop: ${String(segment.stop ?? '—')}`;
    const range = toDisplayRange(segment);
    return `${range.start}–${range.end}`;
}).join('; '));
const length = computed(() => props.feature?.segments.reduce((total, { start, stop }) => total + stop - start, 0));
function text(value) { return typeof value === 'string' ? value : JSON.stringify(value); }
</script>

<template>
    <section v-if="feature" class="feature-details" :data-selected-feature-id="feature.id" :aria-label="copy.selected">
        <div class="feature-details__heading">
            <h4>{{ feature.label || copy.unnamed }}</h4>
            <button type="button" class="gpcs-button gpcs-button--quiet" @click="$emit('clear')">{{ copy.clear }}</button>
        </div>
        <p class="feature-details__status" :data-feature-status="feature.status">{{ copy[feature.status] }}</p>
        <dl>
            <template v-if="feature.type"><dt>{{ copy.type }}</dt><dd>{{ feature.type }}</dd></template>
            <dt>{{ copy.strand }}</dt><dd>{{ feature.strand === 1 ? copy.forward : feature.strand === -1 ? copy.reverse : copy.unknown }}</dd>
            <dt>{{ feature.mappable ? copy.coordinates : copy.rawCoordinates }}</dt><dd class="feature-details__coordinates">{{ ranges || '—' }}</dd>
            <template v-if="feature.mappable"><dt>{{ copy.length }}</dt><dd>{{ length }} bp</dd></template>
            <dt>{{ copy.source }}</dt><dd>{{ feature.source === 'regions' ? copy.legacy : copy.modern }}</dd>
            <template v-if="feature.provenance != null"><dt>{{ copy.provenance }}</dt><dd>{{ text(feature.provenance) }}</dd></template>
            <template v-if="feature.sourceStatus != null"><dt>{{ copy.status }}</dt><dd>{{ text(feature.sourceStatus) }}</dd></template>
        </dl>
        <p v-for="diagnostic in feature.diagnostics" :key="diagnostic" class="feature-details__note">{{ copy.diagnostics[diagnostic] || diagnostic }}</p>
        <p v-if="feature.mappable && feature.segments.length > 1" class="feature-details__note">{{ copy.joined }}</p>
        <p v-if="feature.mappable && feature.strand === 0" class="feature-details__note">{{ copy.unknownNote }}</p>
        <div class="feature-details__actions">
            <button type="button" class="gpcs-button" data-copy-scope="reference" :disabled="!feature.mappable" @click="$emit('copy-reference')">{{ copy.reference }}</button>
            <button type="button" class="gpcs-button" data-copy-scope="feature" :disabled="!feature.mappable || feature.strand === 0" @click="$emit('copy-feature')">{{ copy.feature }}</button>
        </div>
    </section>
</template>

<style scoped>
.feature-details { margin-top: 20px; padding: 16px 0; border-top: 1px solid var(--color-border-default); }
.feature-details__heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; }
.feature-details h4 { font-size: 1rem; font-weight: 600; overflow-wrap: anywhere; min-width: 0; }
.feature-details__status, .feature-details__note { color: var(--color-text-secondary); font-size: 0.8125rem; }
.feature-details dl { display: grid; grid-template-columns: minmax(110px, 180px) minmax(0, 1fr); gap: 6px 16px; margin: 12px 0; font-size: 0.875rem; }
.feature-details dt { color: var(--color-text-secondary); }
.feature-details dd { margin: 0; overflow-wrap: anywhere; }
.feature-details__coordinates { font-family: var(--font-family-mono); }
.feature-details__note + .feature-details__note { margin-top: 6px; }
.feature-details__actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
@media (max-width: 479px) { .feature-details dl { grid-template-columns: 1fr; gap: 2px; } .feature-details dd { margin-bottom: 8px; } }
</style>
