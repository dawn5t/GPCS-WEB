<template>
<div class="tooltip-preview" v-show="visible" @mouseleave="hide">
    <div class="tooltip-preview-title">
        <span class="tooltip-preview-ID">{{ $t('experiment.Experiment') }} {{ ID }}</span>
        <span class="tooltip-preview-close" @click="hide">&times;</span>
    </div>
    <ul v-if="item">
        <li>
            <span>{{ $t('experiment.Name') }}: </span>
            <span>{{ item.name }}</span>
        </li>
        <li>
            <span>{{ $t('experiment.Date') }}: </span>
            <span>{{ item.date }}</span>
        </li>
        <li>
            <span>{{ $t('experiment.Author') }}: </span>
            <span>{{ item.author }}</span>
        </li>
    </ul>
    <div class="tooltip-preview-link">
        <RouterLink :to="{name: 'experiment', params: {ID: this.ID}}" target="_blank">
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
            entityType: 'experiment'
        }
    }
}
</script>
