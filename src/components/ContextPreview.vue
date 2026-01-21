<template>
<div class="tooltip-preview" v-show="visible" @mouseleave="hide">
    <div class="tooltip-preview-title">
        <span class="tooltip-preview-ID">{{ $t('context.Context') }} {{ ID }}</span>
        <span class="tooltip-preview-close" @click="hide">&times;</span>
    </div>
    <ul v-if="item">
        <li>
            <span>{{ $t('context.Name') }}: </span>
            <span>{{ item.name }}</span>
        </li>
        <li>
            <span>{{ $t('context.Type') }}: </span>
            <span>{{ item.type }}</span>
        </li>
    </ul>
    <div class="tooltip-preview-link">
        <RouterLink :to="{name: 'context', params: {ID: this.ID}}" target="_blank">
            {{ $t('preview.See detail') }}
        </RouterLink>
    </div>
</div>
</template>

<script>
import BasePreview from './BasePreview.vue';

export default {
    extends: BasePreview,
    data() {
        return {
            entityType: 'context'
        }
    }
}
</script>
