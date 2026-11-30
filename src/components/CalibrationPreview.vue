<template>
<div class="tooltip-preview tooltip-preview-wrap" 
    v-show="visible" @mouseleave="blur">
    <div class="tooltip-preview-title">
        <span class="tooltip-preview-ID">{{ $t('calibration.Calibration') }} {{ ID }}</span>
        <span class="tooltip-preview-close" @click="hide">&times;</span>
    </div>
    <ul v-if="item">
        <li>
            <span>{{ $t('calibration.Name') }}: </span>
            <span>{{ item.name }}</span>
        </li>
        <li>
            <span>{{ $t('calibration.Date') }}: </span>
            <span>{{ item.date }}</span>
        </li>
        <li>
            <span>{{ $t('calibration.Author') }}: </span>
            <span>{{ item.author }}</span>
        </li>
        <li>
            <span>{{ $t('calibration.Target parts') }}:</span>
            <span v-for="(ID, index) of item.partIDs">
                <span v-if="index" class="list-separator-inline">,</span>
                <RouterLink v-if="ID" :to="{name: 'part', params: {ID: ID}, query: contextKey ? {context: contextKey} : {}}">
                    {{ ID }}    
                </RouterLink>
            </span>
        </li>
        <li>
            <span>{{ $t('calibration.Associated contexts') }}:</span>
            <span v-for="(ID, index) of item.contextIDs">
                <span v-if="index" class="list-separator-inline">,</span>
                <RouterLink v-if="ID" :to="{name: 'context', params: {ID: ID}, query: contextKey ? {context: contextKey} : {}}">
                    {{ ID }}    
                </RouterLink>
            </span>
        </li>
        <li>
            <span>{{ $t('calibration.Experiments') }}:</span>
            <span v-for="(ID, index) of item.experimentIDs">
                <span v-if="index" class="list-separator-inline">,</span>
                <RouterLink v-if="ID" :to="{name: 'experiment', params: {ID: ID}, query: contextKey ? {context: contextKey} : {}}">
                    {{ ID }}    
                </RouterLink>
            </span>
        </li>
    </ul>
</div>
</template>

<script>
import BasePreview from './BasePreview.vue';

export default {
    extends: BasePreview,
    props: { contextKey: { type: String, default: '' } },
    data() {
        return {
            entityType: 'calibration'
        }
    }
}
</script>
