<script>
import MetadataField from './MetadataField.vue';
import '/src/assets/MetadataInput.css';
export default {
    components: { MetadataField },
    props: { specifications: Array, enumerations: Object, validationErrors: Object, collapseOptional: Boolean },
    data() { return { values: {} }; },
    computed: {
        primarySpecifications() { return (this.specifications || []).filter(entry => !this.collapseOptional || entry.mandatory); },
        optionalSpecifications() { return this.collapseOptional ? (this.specifications || []).filter(entry => !entry.mandatory) : []; }
    },
    emits: ['mounted'],
    mounted() { this.$emit('mounted'); }
};
</script>
<template>
    <div class="metadata-grid">
        <MetadataField v-for="entry in primarySpecifications" :key="entry.ID" :entry="entry" v-model="values[entry.ID]"
                       :options="enumerations?.[entry.ID]" :error="validationErrors?.[entry.ID]" />
    </div>
    <details v-if="optionalSpecifications.length" class="metadata-optionalGroup">
        <summary>{{ $t('upload.Optional metadata') }} ({{ optionalSpecifications.length }})</summary>
        <div class="metadata-grid">
            <MetadataField v-for="entry in optionalSpecifications" :key="entry.ID" :entry="entry" v-model="values[entry.ID]"
                           :options="enumerations?.[entry.ID]" :error="validationErrors?.[entry.ID]" />
        </div>
    </details>
</template>
