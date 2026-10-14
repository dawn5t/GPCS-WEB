<script>
import RelationshipBrowser from '@/components/RelationshipBrowser.vue';

export default {
    components: { RelationshipBrowser },
    props: { ID: { type: String, required: true } },
};
</script>

<template>
<RelationshipBrowser class="context-relationships" entityType="context" :ID="ID" />
</template>

<style scoped>
.context-relationships {
    min-width: 0;
    max-width: 100%;
}
</style>
