<script>

import IconViewMore from './icons/IconViewMore.vue';

import '../assets/MeasureCollectionTooltip.css';

export default {
    components: {
        IconViewMore
    },
    props: {
        conditions: Array
    }
}
</script>

<template>

<span v-for="(condition, index) in this.$props['conditions']">
    <span v-if="index < 2">
        <span v-if="index > 0">; </span>
        <span>{{ condition.name }}</span>
        <span>: </span>
        <span>{{ condition.value }}</span>
        <span v-if="condition.unit"> ({{ condition.unit }})</span>
    </span>
</span>

<span v-if="this.$props['conditions'].length > 2" class="tooltip-measureCollection">
    <span class="icon-viewMore"><IconViewMore /></span>
    <div class="tooltip-measureCollection-content">
        <table>
        <thead>
            <tr>
                <th>{{ $t('measure.Name') }}</th>
                <th>{{ $t('measure.Value') }}</th>
                <th>{{ $t('measure.Unit') }}</th>
            </tr>
        </thead>
        <tbody>
            <tr v-for="(condition, index) in this.$props['conditions']">
                <td>{{ condition.name }}</td>
                <td>{{ condition.value }}</td>
                <td>{{ condition.unit }}</td>
            </tr>
        </tbody>
        </table>
    </div>
</span>

</template>
