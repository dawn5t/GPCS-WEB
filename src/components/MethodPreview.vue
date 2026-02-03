<template>
<div class="tooltip-preview tooltip-preview-wrap" 
    v-show="visible" @mouseleave="hide">
    <div class="tooltip-preview-title">
        <span class="tooltip-preview-ID">{{ $t('method.Method') }} {{ ID }}</span>
        <span class="tooltip-preview-close" @click="hide">&times;</span>
    </div>
    <ul v-if="item">
        <li>
            <span>{{ $t('method.Name') }}: </span>
            <span>{{ item.name }}</span>
        </li>
        <li>
            <span>{{ $t('method.Author') }}: </span>
            <span>{{ item.author }}</span>
        </li>
    </ul>
    <div class="tooltip-preview-link">
        <RouterLink :to="{name: 'method', params: {ID: this.ID}}" target="_blank">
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
            entityType: 'method'
        }
    }
}
</script>
