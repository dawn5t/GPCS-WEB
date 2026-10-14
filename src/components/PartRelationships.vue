<script>
import PartSelectionExport from '@/components/PartSelectionExport.vue';
import RelationshipBrowser from '@/components/RelationshipBrowser.vue';

export default {
    components: { PartSelectionExport, RelationshipBrowser },
    props: {
        ID: { type: String, required: true },
        part: { type: Object, default: () => ({}) },
    },
};
</script>

<template>
<section class="part-relationships">
    <RelationshipBrowser entityType="part" :ID="ID" />
    <PartSelectionExport :rootPartIDs="[ID]" :rootParts="part?.ID ? [part] : []" />
</section>
</template>

<style scoped>
.part-relationships {
    min-width: 0;
    max-width: 100%;
}
</style>
