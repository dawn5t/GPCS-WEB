<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import FeatureDetails from '@/components/FeatureDetails.vue';
import { assignFeatureLanes, clipFeatureTracks, complementSequence, getFeatureSequence, toDisplayRange } from '@/utils/sequenceFeatures.js';
import { featureColor, layoutFeatureLabels } from '@/utils/sequenceFeatureLayout.js';

const props = defineProps({
    sequence: { type: String, default: '' },
    features: { type: Array, default: () => [] },
    selectedFeatureID: { type: String, default: null },
    insertStart: { type: Number, default: undefined },
    insertStop: { type: Number, default: undefined },
});
const emit = defineEmits(['select-feature', 'copy', 'copy-error']);
const { locale } = useI18n();
const instanceID = useId();
const mapElement = ref(null);
const basesPerRow = ref(60);
const mapWidth = ref(880);
const fontRevision = ref(0);
const windowStart = ref(0);
const jumpPosition = ref('1');
const jumpError = ref(false);
const clipboardState = ref('');
const copiedScope = ref('');
const copying = ref(false);
const WINDOW_SIZE = 600;
let observer;
let textContext;
let disposed = false;
let copyGeneration = 0;
const copy = computed(() => locale.value === 'zh' ? {
    whole: '复制完整序列', empty: '暂无序列', noFeatures: '暂无序列标注',
    unverified: '部分标注的坐标尚未确认，或暂不支持精确定位；可在标注列表查看原始记录。',
    stale: '序列已修改，原有标注已失效。旧记录保留在标注列表中，重新核验前不会显示在图谱上。',
    window: '显示位置', total: '序列长度', previous: '上一段', next: '下一段', jump: '跳转到碱基', go: '跳转',
    invalidJump: '请输入序列范围内的整数位置（从 1 开始）。', annotations: '标注列表', unnamed: '未命名标注',
    verified: '可定位', raw: '原始坐标', unmapped: '未定位', unknown: '方向未知',
    hint: '位置从 1 开始，含首尾。上行为参考链（5′ → 3′），下行为互补链（3′ → 5′）。点击标注查看详情。',
    rawHint: '原始文本包含非 IUPAC DNA 字符，已保持原始偏移；互补链和精确标注暂不可用。',
    inserted: '插入区以灰色底纹显示。', copied: '已复制', failed: '复制失败，请检查浏览器剪贴板权限后重试。',
    copying: '正在复制…', sequence: '完整序列', reference: '参考方向序列', feature: '标注方向序列', legend: '标注类型', other: '其他标注',
} : {
    whole: 'Copy full sequence', empty: 'No sequence available', noFeatures: 'No sequence annotations',
    unverified: 'Some annotations have unverified coordinates or cannot be mapped exactly. Their raw records are available in the annotation list.',
    stale: 'The sequence has changed and previous annotations are stale. Original records remain in the list and are not mapped until reviewed.',
    window: 'Showing positions', total: 'Sequence length', previous: 'Previous window', next: 'Next window', jump: 'Jump to base', go: 'Go',
    invalidJump: 'Enter an integer position within the sequence, starting at 1.', annotations: 'Annotation list', unnamed: 'Unnamed annotation',
    verified: 'Mapped', raw: 'Raw coordinates', unmapped: 'Not mapped', unknown: 'Unknown strand',
    hint: 'Positions are 1-based and inclusive. The upper row is the reference strand (5′ → 3′); the lower row is its complement (3′ → 5′). Select an annotation for details.',
    rawHint: 'The original text contains non-IUPAC DNA characters. Offsets are preserved; the complementary strand and exact annotations are unavailable.',
    inserted: 'Gray shading marks the insert.', copied: 'Copied', failed: 'Copy failed. Check browser clipboard permissions and try again.',
    copying: 'Copying…', sequence: 'full sequence', reference: 'reference-direction sequence', feature: 'feature-direction sequence', legend: 'Annotation types', other: 'Other annotations',
});

const selectedFeature = computed(() => props.features.find(feature => feature.id === props.selectedFeatureID) ?? null);
const lanes = computed(() => assignFeatureLanes(props.features));
const featureTypes = computed(() => [...new Set(props.features.filter(feature => feature.mappable).map(feature =>
    ['RBS', 'CDS', 'PROMOTER', 'TERMINATOR'].includes(feature.type.toUpperCase()) ? feature.type.toUpperCase() : 'other'))]);
const selectedColor = computed(() => featureColor(selectedFeature.value?.type));
const windowStop = computed(() => Math.min(props.sequence.length, windowStart.value + WINDOW_SIZE));
const validDNA = computed(() => /^[ACGTRYSWKMBDHVN]+$/i.test(props.sequence));
const hasUnmapped = computed(() => props.features.some(feature => !feature.mappable));
const hasStale = computed(() => props.features.some(feature => feature.sourceStatus === 'stale'));
const insertRange = computed(() => ({ start: props.insertStart ?? 0, stop: props.insertStop ?? props.sequence.length }));
const hasInsert = computed(() => (props.insertStart !== undefined || props.insertStop !== undefined)
    && Number.isSafeInteger(insertRange.value.start) && Number.isSafeInteger(insertRange.value.stop)
    && insertRange.value.start >= 0 && insertRange.value.stop > insertRange.value.start && insertRange.value.stop <= props.sequence.length);
const rows = computed(() => {
    const result = [];
    for (let start = windowStart.value; start < windowStop.value; start += basesPerRow.value) {
        const stop = Math.min(start + basesPerRow.value, windowStop.value);
        const tracks = clipFeatureTracks(lanes.value, start, stop);
        const callouts = layoutFeatureLabels(tracks, {
            rowStart: start, baseCount: basesPerRow.value,
            cellWidth: Math.max(1, (mapWidth.value - 44) / basesPerRow.value), measureText: measureFeatureLabel,
        });
        const labelLanes = Array.from({ length: Math.max(-1, ...callouts.map(track => track.labelLane)) + 1 },
            (_, lane) => callouts.filter(track => track.labelLane === lane));
        const reference = props.sequence.slice(start, stop);
        const complement = complementSequence(reference);
        result.push({ start, stop, labelLanes,
            bases: reference.split('').map((base, index) => ({ base, complement: complement[index], index: start + index })),
        });
    }
    return result;
});

function featureLabel(feature) { return feature.label || copy.value.unnamed; }
function measureFeatureLabel(feature) {
    void fontRevision.value;
    const label = featureLabel(feature);
    return textContext ? textContext.measureText(label).width : Array.from(label).reduce((width, char) => width + (char.charCodeAt(0) > 255 ? 12 : 8), 0);
}
function featureRange(feature) {
    return feature.segments.map(segment => {
        if (!feature.mappable) return `${String(segment.start ?? '—')} → ${String(segment.stop ?? '—')}`;
        const range = toDisplayRange(segment);
        return `${range.start}–${range.end}`;
    }).join(', ');
}
function trackLabel(feature) {
    return `${featureLabel(feature)}, ${featureRange(feature)}, ${feature.strand === 1 ? '+' : feature.strand === -1 ? '−' : copy.value.unknown}`;
}
function isSelected(index) {
    return selectedFeature.value?.mappable && selectedFeature.value.segments.some(segment => index >= segment.start && index < segment.stop);
}
function isInsert(index) { return hasInsert.value && index >= insertRange.value.start && index < insertRange.value.stop; }
function showBase(index) {
    windowStart.value = Math.floor(index / WINDOW_SIZE) * WINDOW_SIZE;
    jumpPosition.value = String(index + 1);
    jumpError.value = false;
}
function selectFeature(feature, fromList = false) {
    clipboardState.value = '';
    emit('select-feature', feature.id);
    if (feature.mappable && fromList) {
        showBase(feature.segments[0].start);
        nextTick(() => {
            const target = Array.from(mapElement.value?.querySelectorAll('.sequence-feature-label') ?? [])
                .find(element => element.dataset.featureId === feature.id);
            target?.focus({ preventScroll: true });
            target?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        });
    }
}
function clearSelection() { clipboardState.value = ''; emit('select-feature', null); }
function changeWindow(direction) {
    showBase(Math.max(0, Math.min(props.sequence.length - 1, windowStart.value + direction * WINDOW_SIZE)));
}
function jump() {
    const value = Number(jumpPosition.value);
    if (!Number.isSafeInteger(value) || value < 1 || value > props.sequence.length) { jumpError.value = true; return; }
    showBase(value - 1);
    nextTick(() => {
        const target = mapElement.value?.querySelector(`[data-row-start="${windowStart.value + Math.floor((value - 1 - windowStart.value) / basesPerRow.value) * basesPerRow.value}"]`);
        target?.focus({ preventScroll: true });
        target?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    });
}
async function copyToClipboard(scope) {
    if (copying.value) return;
    const feature = selectedFeature.value;
    const text = scope === 'sequence' ? props.sequence : getFeatureSequence(props.sequence, feature, scope);
    if (text == null || text.length === 0) return;
    const generation = ++copyGeneration;
    copying.value = true;
    clipboardState.value = '';
    copiedScope.value = scope;
    try {
        if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
        await navigator.clipboard.writeText(text);
        if (generation !== copyGeneration) return;
        clipboardState.value = 'success';
        emit('copy', { scope, ...(scope === 'sequence' ? {} : { featureID: feature.id }), text });
    } catch {
        if (generation !== copyGeneration) return;
        clipboardState.value = 'error';
        emit('copy-error', scope);
    } finally {
        if (generation === copyGeneration) copying.value = false;
    }
}
watch(() => props.sequence, () => {
    windowStart.value = 0;
    jumpPosition.value = '1';
    jumpError.value = false;
    clipboardState.value = '';
    copying.value = false;
    copyGeneration += 1;
});
watch(selectedFeature, () => {
    clipboardState.value = '';
    copying.value = false;
    copyGeneration += 1;
    const feature = selectedFeature.value;
    if (feature?.mappable && !feature.segments.some(segment => segment.start < windowStop.value && segment.stop > windowStart.value))
        showBase(feature.segments[0].start);
}, { immediate: true });
onMounted(() => {
    textContext = document.createElement('canvas').getContext('2d');
    if (textContext) textContext.font = `12px ${getComputedStyle(mapElement.value).fontFamily}`;
    fontRevision.value += 1;
    document.fonts?.ready.then(() => { if (!disposed) fontRevision.value += 1; });
    const resize = () => {
        const width = mapElement.value?.clientWidth ?? 0;
        if (width > 0) {
            mapWidth.value = width;
            basesPerRow.value = Math.max(8, Math.min(80, Math.floor((width - 44) / 11)));
        }
    };
    resize();
    observer = new ResizeObserver(resize);
    if (mapElement.value) observer.observe(mapElement.value);
});
onBeforeUnmount(() => { disposed = true; observer?.disconnect(); copyGeneration += 1; });
</script>

<template>
    <div class="sequence-feature-viewer" :style="{ '--selected-feature-color': selectedColor }">
        <div class="sequence-viewer__toolbar">
            <p class="sequence-viewer__length">{{ copy.total }} <strong>{{ sequence.length.toLocaleString() }}</strong> bp</p>
            <button class="gpcs-button" type="button" data-copy-scope="sequence" :disabled="!sequence.length || copying" @click="copyToClipboard('sequence')">{{ copy.whole }}</button>
        </div>
        <p v-if="!sequence.length" class="sequence-viewer__note">{{ copy.empty }}</p>
        <template v-else>
            <p class="sequence-viewer__note">{{ validDNA ? copy.hint : copy.rawHint }} <span v-if="hasInsert">{{ copy.inserted }}</span></p>
            <p v-if="hasStale" class="sequence-viewer__note sequence-viewer__unmapped">{{ copy.stale }}</p>
            <p v-else-if="hasUnmapped" class="sequence-viewer__note sequence-viewer__unmapped">{{ copy.unverified }}</p>
            <p v-if="!features.length" class="sequence-viewer__note sequence-viewer__empty-features">{{ copy.noFeatures }}</p>
            <ul v-if="featureTypes.length" class="sequence-feature-legend" :aria-label="copy.legend">
                <li v-for="type in featureTypes" :key="type"><span :style="{ backgroundColor: featureColor(type) }" aria-hidden="true"></span>{{ type === 'other' ? copy.other : type }}</li>
            </ul>
            <div class="sequence-window-controls">
                <p class="sequence-window-status" aria-live="polite">{{ copy.window }} <strong>{{ windowStart + 1 }}–{{ windowStop }}</strong> / {{ sequence.length }} bp</p>
                <div v-if="sequence.length > WINDOW_SIZE" class="sequence-window-controls__pages">
                    <button type="button" class="gpcs-button" data-window-action="previous" :disabled="windowStart === 0" @click="changeWindow(-1)">{{ copy.previous }}</button>
                    <button type="button" class="gpcs-button" data-window-action="next" :disabled="windowStop === sequence.length" @click="changeWindow(1)">{{ copy.next }}</button>
                </div>
                <form class="sequence-jump" @submit.prevent="jump">
                    <label :for="`sequence-jump-${instanceID}`">{{ copy.jump }}</label>
                    <input :id="`sequence-jump-${instanceID}`" v-model="jumpPosition" inputmode="numeric" type="text" :aria-invalid="jumpError" :aria-describedby="jumpError ? `sequence-jump-error-${instanceID}` : undefined">
                    <button type="submit" class="gpcs-button">{{ copy.go }}</button>
                </form>
                <p v-if="jumpError" :id="`sequence-jump-error-${instanceID}`" class="sequence-viewer__error" role="alert">{{ copy.invalidJump }}</p>
            </div>
        </template>
        <div ref="mapElement" class="sequence-map" :data-window-start="windowStart" :data-window-stop="windowStop" :data-bases-per-row="basesPerRow">
            <div v-for="row in rows" :key="row.start" class="sequence-row" :data-row-start="row.start" tabindex="-1" :aria-label="`${row.start + 1}–${row.stop} bp`" :style="{ '--base-count': basesPerRow }">
                <div class="sequence-base-grid sequence-row__ruler"><span :style="{ gridColumn: `2 / span ${Math.min(6, row.bases.length)}` }">{{ row.start + 1 }}</span><span v-if="row.bases.length > 10" class="sequence-row__end-position" :style="{ gridColumn: `${row.bases.length - 4} / ${row.bases.length + 2}` }">{{ row.stop }}</span></div>
                <div v-for="(tracks, laneIndex) in row.labelLanes" :key="laneIndex" class="sequence-base-grid sequence-feature-tracks">
                    <template v-for="track in tracks" :key="`${track.feature.id}-${track.segmentIndex}`">
                    <button type="button" class="sequence-feature-label" :class="{ 'is-selected': selectedFeatureID === track.feature.id }"
                        :data-feature-id="track.feature.id" :aria-pressed="selectedFeatureID === track.feature.id" :aria-label="trackLabel(track.feature)"
                        :style="{ gridColumn: `${track.labelStart + 2} / span ${track.labelSpan}`, '--feature-color': featureColor(track.feature.type) }"
                        @click="selectFeature(track.feature)">{{ featureLabel(track.feature) }}</button>
                    <svg class="sequence-feature-connector" :viewBox="`0 0 ${basesPerRow} 10`" preserveAspectRatio="none" aria-hidden="true">
                        <path :d="`M ${track.labelStart + track.labelSpan / 2} 0 L ${track.anchor} 10`" :stroke="featureColor(track.feature.type)" vector-effect="non-scaling-stroke" />
                    </svg>
                    <button type="button" tabindex="-1"
                        class="sequence-feature-track" :class="{ 'is-selected': selectedFeatureID === track.feature.id, 'continues-before': track.continuesBefore, 'continues-after': track.continuesAfter }"
                        :data-feature-id="track.feature.id" :data-segment-start="track.segment.start" :data-segment-stop="track.segment.stop" :data-terminal="track.terminal"
                        :aria-pressed="selectedFeatureID === track.feature.id" :aria-label="trackLabel(track.feature)" :title="trackLabel(track.feature)"
                        :style="{ gridColumn: `${track.segment.start - row.start + 2} / span ${track.segment.stop - track.segment.start}`, '--feature-color': featureColor(track.feature.type) }"
                        @click="selectFeature(track.feature)"></button>
                    </template>
                </div>
                <div class="sequence-base-grid sequence-reference-row" role="group" :aria-label="`5′ ${sequence.slice(row.start, row.stop)} 3′`">
                    <span class="sequence-strand-label" aria-hidden="true">5′</span>
                    <span v-for="base in row.bases" :key="base.index" class="sequence-base" :class="{ 'is-selected': isSelected(base.index), 'is-insert': isInsert(base.index) }" :data-base-index="base.index" :title="`${base.index + 1}: ${base.base}`" aria-hidden="true">{{ base.base }}</span>
                    <span class="sequence-strand-label sequence-strand-label--end" :style="{ gridColumn: row.bases.length + 2 }" aria-hidden="true">3′</span>
                </div>
                <div v-if="validDNA" class="sequence-base-grid sequence-complement-row" role="group" :aria-label="`3′ ${complementSequence(sequence.slice(row.start, row.stop))} 5′`">
                    <span class="sequence-strand-label" aria-hidden="true">3′</span>
                    <span v-for="base in row.bases" :key="base.index" class="sequence-base" :class="{ 'is-selected': isSelected(base.index), 'is-insert': isInsert(base.index) }" :data-base-index="base.index" :title="`${base.index + 1}: ${base.complement}`" aria-hidden="true">{{ base.complement }}</span>
                    <span class="sequence-strand-label sequence-strand-label--end" :style="{ gridColumn: row.bases.length + 2 }" aria-hidden="true">5′</span>
                </div>
            </div>
        </div>
        <FeatureDetails :feature="selectedFeature" @copy-reference="copyToClipboard('reference')" @copy-feature="copyToClipboard('feature')" @clear="clearSelection" />
        <p class="sequence-copy-status" :class="{ 'sequence-viewer__error': clipboardState === 'error' }" role="status" aria-live="polite" :data-copy-state="clipboardState">
            <template v-if="copying">{{ copy.copying }}</template>
            <template v-else-if="clipboardState === 'success'">{{ copy.copied }}: {{ copy[copiedScope] }}</template>
            <template v-else-if="clipboardState === 'error'">{{ copy.failed }}</template>
        </p>
        <details v-if="features.length" class="sequence-annotation-list">
            <summary>{{ copy.annotations }} <span>{{ features.length }}</span></summary>
            <ul>
                <li v-for="feature in features" :key="feature.id">
                    <button type="button" :data-feature-id="feature.id" :data-feature-status="feature.status" :aria-pressed="selectedFeatureID === feature.id" @click="selectFeature(feature, true)">
                        <span class="sequence-annotation-list__label">{{ featureLabel(feature) }}</span>
                        <span class="sequence-annotation-list__range">{{ feature.mappable ? '' : `${copy.raw}: ` }}{{ featureRange(feature) }}</span>
                        <span class="sequence-annotation-list__status">{{ feature.mappable ? copy.verified : copy.unmapped }} ({{ feature.strand === 1 ? '+' : feature.strand === -1 ? '−' : copy.unknown }})</span>
                    </button>
                </li>
            </ul>
        </details>
    </div>
</template>

<style scoped>
.sequence-feature-viewer { min-width: 0; }
.sequence-viewer__toolbar { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 16px; }
.sequence-viewer__length { font-size: 0.875rem; }
.sequence-viewer__length strong { margin-left: 8px; font-family: var(--font-family-mono); font-weight: 500; }
.sequence-viewer__note { max-width: 90ch; color: var(--color-text-secondary); font-size: 0.8125rem; margin-top: 10px; }
.sequence-window-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; margin: 20px 0 12px; padding-top: 12px; border-top: 1px solid var(--color-border-default); font-size: 0.8125rem; }
.sequence-window-status { flex-grow: 1; }
.sequence-window-status strong { font-weight: 500; font-family: var(--font-family-mono); }
.sequence-window-controls__pages { display: flex; flex-wrap: wrap; gap: 8px; }
.sequence-jump { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.sequence-jump input { width: 76px; min-height: 44px; padding: 6px 8px; border: 1px solid var(--color-control-border); border-radius: var(--radius-sm); background: white; font-family: var(--font-family-mono); font-size: 1rem; }
.sequence-jump input:focus-visible, .sequence-annotation-list summary:focus-visible, .sequence-annotation-list button:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }
.sequence-jump input[aria-invalid='true'] { border-color: var(--color-danger-text); }
.sequence-viewer__error { color: var(--color-danger-text); font-size: 0.8125rem; }
.sequence-window-controls > .sequence-viewer__error { flex-basis: 100%; }
.sequence-map { width: 100%; min-width: 0; }
.sequence-row { margin-top: 18px; padding: 0 0 12px; border-bottom: 1px solid var(--color-border-soft); }
.sequence-row:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 3px; }
.sequence-row__ruler { padding-bottom: 3px; font-family: var(--font-family-mono); font-size: 0.6875rem; color: var(--color-text-secondary); }
.sequence-row__ruler span { grid-row: 1; }
.sequence-row__end-position { text-align: right; }
.sequence-base-grid { display: grid; grid-template-columns: 22px repeat(var(--base-count), minmax(0, 1fr)) 22px; align-items: center; }
.sequence-feature-legend { display: flex; flex-wrap: wrap; gap: 8px 20px; list-style: none; padding: 0; margin-top: 12px; font-size: .8125rem; }
.sequence-feature-legend li { display: inline-flex; align-items: center; gap: 6px; }
.sequence-feature-legend li > span { width: 16px; height: 6px; }
.sequence-feature-tracks { grid-template-rows: auto 10px 12px; margin-bottom: 8px; }
.sequence-feature-label { grid-row: 1; align-self: end; min-width: 0; width: 100%; padding: 2px 4px; border: 0; border-radius: 0; background: transparent; color: var(--feature-color); font-size: 12px; line-height: 18px; text-align: center; overflow-wrap: anywhere; white-space: normal; cursor: pointer; }
.sequence-feature-label:hover, .sequence-feature-label.is-selected { text-decoration: underline; text-underline-offset: 3px; }
.sequence-feature-label.is-selected { font-weight: 700; }
.sequence-feature-connector { grid-column: 2 / -2; grid-row: 2; width: 100%; height: 10px; pointer-events: none; overflow: visible; fill: none; }
.sequence-feature-track { grid-row: 3; min-width: 0; width: 100%; height: 12px; padding: 0; border: 1px solid var(--feature-color); border-radius: 0; background: var(--feature-color); cursor: pointer; }
.sequence-feature-track:hover, .sequence-feature-track.is-selected { box-shadow: inset 0 0 0 2px var(--color-text-primary); }
.sequence-feature-label:focus-visible, .sequence-feature-track:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; z-index: 1; }
.sequence-feature-track[data-terminal='1'] { clip-path: polygon(0 0, calc(100% - 5px) 0, 100% 50%, calc(100% - 5px) 100%, 0 100%); }
.sequence-feature-track[data-terminal='-1'] { clip-path: polygon(5px 0, 100% 0, 100% 100%, 5px 100%, 0 50%); }
.sequence-feature-track.continues-before { border-left-style: dashed; }
.sequence-feature-track.continues-after { border-right-style: dashed; }
.sequence-base { text-align: center; font-family: var(--font-family-mono); font-size: 12px; line-height: 22px; white-space: pre; }
.sequence-base.is-insert { background: var(--color-bg-subtle); }
.sequence-base.is-selected { color: var(--color-text-inverse); background: var(--selected-feature-color); }
.sequence-complement-row { color: var(--color-text-secondary); }
.sequence-strand-label { text-align: left; font-family: var(--font-family-mono); color: var(--color-text-secondary); font-size: 11px; }
.sequence-strand-label--end { text-align: right; }
.sequence-copy-status { margin-top: 8px; font-size: 0.8125rem; }
.sequence-copy-status:empty { margin: 0; }
.sequence-annotation-list { margin-top: 20px; border-top: 1px solid var(--color-border-default); }
.sequence-annotation-list summary { padding: 12px 0; min-height: 44px; cursor: pointer; font-size: 0.875rem; }
.sequence-annotation-list summary span { margin-left: 8px; color: var(--color-text-secondary); }
.sequence-annotation-list ul { list-style: none; padding: 0; }
.sequence-annotation-list li { border-top: 1px solid var(--color-border-soft); }
.sequence-annotation-list button { display: grid; grid-template-columns: minmax(0, 1fr) minmax(120px, 0.7fr) auto; gap: 8px 16px; align-items: start; width: 100%; min-height: 44px; padding: 12px 2px; text-align: left; cursor: pointer; font-size: 0.8125rem; }
.sequence-annotation-list button:hover, .sequence-annotation-list button[aria-pressed='true'] { background: var(--color-bg-subtle); }
.sequence-annotation-list__label { font-weight: 500; overflow-wrap: anywhere; }
.sequence-annotation-list__range { font-family: var(--font-family-mono); overflow-wrap: anywhere; }
.sequence-annotation-list__status { color: var(--color-text-secondary); }
@media (max-width: 599px) {
    .sequence-annotation-list button { grid-template-columns: minmax(0, 1fr); gap: 4px; }
    .sequence-window-controls { align-items: flex-start; }
    .sequence-window-status { flex-basis: 100%; }
}
@media (forced-colors: active) { .sequence-base.is-selected { background: Highlight; color: HighlightText; } }
</style>
