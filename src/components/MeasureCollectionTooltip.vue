<script setup>
import { computed, onBeforeUnmount, onDeactivated, ref, useId, watch } from 'vue';
import IconViewMore from './icons/IconViewMore.vue';
import '../assets/MeasureCollectionTooltip.css';

const props = defineProps({ conditions: { type: Array, default: () => [] } });
const conditions = computed(() => props.conditions ?? []);
const trigger = ref(null), panel = ref(null), open = ref(false);
const panelId = `measure-conditions-${useId()}`;
let closeTimer;

function cancelClose() { clearTimeout(closeTimer); }

function positionPopover() {
    const popover = panel.value;
    if (!popover?.matches(':popover-open') || !trigger.value) return;
    const anchor = trigger.value.getBoundingClientRect();
    const viewport = window.visualViewport;
    const leftEdge = (viewport?.offsetLeft ?? 0) + 12;
    const topEdge = (viewport?.offsetTop ?? 0) + 12;
    const rightEdge = leftEdge + (viewport?.width ?? window.innerWidth) - 24;
    const bottomEdge = topEdge + (viewport?.height ?? window.innerHeight) - 24;
    if (anchor.bottom < topEdge || anchor.top > bottomEdge || anchor.right < leftEdge || anchor.left > rightEdge) {
        closePopover();
        return;
    }

    // Rectangles include CSS zoom; fixed-position style lengths use local CSS pixels.
    const scale = popover.getBoundingClientRect().width / popover.offsetWidth || 1;
    popover.style.maxWidth = `${(rightEdge - leftEdge) / scale}px`;
    const naturalHeight = (popover.scrollHeight + popover.offsetHeight - popover.clientHeight) * scale;
    const below = Math.max(0, bottomEdge - anchor.bottom - 6);
    const above = Math.max(0, anchor.top - topEdge - 6);
    const opensAbove = naturalHeight > below && above > below;
    popover.style.maxHeight = `${(opensAbove ? above : below) / scale}px`;

    const bounds = popover.getBoundingClientRect();
    const left = Math.max(leftEdge, Math.min(anchor.right - bounds.width, rightEdge - bounds.width));
    const top = opensAbove ? anchor.top - 6 - bounds.height : anchor.bottom + 6;
    popover.style.left = `${left / scale}px`;
    popover.style.top = `${Math.max(topEdge, Math.min(top, bottomEdge - bounds.height)) / scale}px`;
}

function stopListening() {
    window.removeEventListener('scroll', onScroll, true);
    window.removeEventListener('resize', positionPopover);
    window.visualViewport?.removeEventListener('resize', positionPopover);
    window.visualViewport?.removeEventListener('scroll', closePopover);
}

function closePopover() {
    cancelClose();
    if (panel.value?.matches(':popover-open')) panel.value.hidePopover();
    open.value = false;
    stopListening();
}

function onScroll(event) {
    if (event.target instanceof Node && panel.value?.contains(event.target)) return;
    closePopover();
}

function showPopover() {
    cancelClose();
    if (!panel.value) return;
    if (!panel.value.matches(':popover-open')) {
        panel.value.showPopover();
        open.value = true;
        window.addEventListener('scroll', onScroll, true);
        window.addEventListener('resize', positionPopover);
        window.visualViewport?.addEventListener('resize', positionPopover);
        window.visualViewport?.addEventListener('scroll', closePopover);
    }
    positionPopover();
}

function focusPopover() {
    showPopover();
    panel.value?.focus({ preventScroll: true });
}

function scheduleClose() {
    cancelClose();
    closeTimer = setTimeout(() => {
        const focused = document.activeElement;
        if (trigger.value?.matches(':hover') || panel.value?.matches(':hover') ||
            trigger.value === focused || panel.value?.contains(focused)) return;
        closePopover();
    }, 160);
}

function onBeforeToggle(event) {
    open.value = event.newState === 'open';
    if (!open.value) {
        cancelClose();
        stopListening();
    }
}

function closeAndFocusTrigger() {
    closePopover();
    trigger.value?.focus({ preventScroll: true });
}

watch(() => props.conditions, closePopover);
onDeactivated(closePopover);
onBeforeUnmount(closePopover);
</script>

<template>
    <span v-for="(condition, index) in conditions.slice(0, 2)" :key="index">
        <span v-if="index">; </span>
        <span>{{ condition.name }}: {{ condition.value }}</span>
        <span v-if="condition.unit"> ({{ condition.unit }})</span>
    </span>
    <template v-if="conditions.length > 2">
        <span class="tooltip-measureCollection">
            <button ref="trigger" type="button" class="icon-viewMore"
                :aria-label="$t('measure.All conditions')" :aria-controls="panelId" :aria-expanded="open" aria-haspopup="dialog"
                @mouseenter="showPopover" @mouseleave="scheduleClose" @blur="scheduleClose" @click="focusPopover" @keydown.down.prevent="focusPopover">
                <IconViewMore aria-hidden="true" />
            </button>
        </span>
        <div ref="panel" :id="panelId" class="tooltip-measureCollection-content" popover="auto" role="dialog"
            :aria-label="$t('measure.All conditions')" tabindex="-1" @beforetoggle="onBeforeToggle"
            @mouseenter="cancelClose" @mouseleave="scheduleClose" @focusout="scheduleClose">
            <div class="tooltip-measureCollection-heading">
                <span>{{ $t('measure.All conditions') }}</span>
                <button type="button" class="tooltip-measureCollection-close" :aria-label="$t('ui.Close')" @click="closeAndFocusTrigger">×</button>
            </div>
            <table>
                <thead><tr><th>{{ $t('measure.Name') }}</th><th>{{ $t('measure.Value') }}</th><th>{{ $t('measure.Unit') }}</th></tr></thead>
                <tbody>
                    <tr v-for="(condition, index) in conditions" :key="index">
                        <td>{{ condition.name }}</td><td>{{ condition.value }}</td><td>{{ condition.unit }}</td>
                    </tr>
                </tbody>
            </table>
        </div>
    </template>
</template>
