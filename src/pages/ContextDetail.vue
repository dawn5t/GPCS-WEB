<script>
import PageHeader from '@/components/PageHeader.vue';
import SectionNav from '@/components/SectionNav.vue';
import StatusNote from '@/components/StatusNote.vue';
import ContextRelationships from '@/components/ContextRelationships.vue';
import ReferenceList from '@/components/ReferenceList.vue';
import BiologicalBackground from '@/components/BiologicalBackground.vue';
import UnitTree from '@/components/UnitTree.vue';
import { objectDetailPage } from '@/utils/objectDetailPage.js';
import '@/assets/ObjectDetail.css';

export default {
    mixins: [objectDetailPage('context')],
    components: { PageHeader, SectionNav, StatusNote, ContextRelationships, ReferenceList, BiologicalBackground, UnitTree },
    computed: {
        context() { return this.detailState.item; },
        hasNote() { return typeof this.context.note === 'string' && this.context.note.trim(); },
        sections() {
            return ['structure', ...(this.hasNote ? ['note'] : []), 'references', 'relationships']
                .map(name => ({ id: 'context-' + name, label: this.copy[name] }));
        },
    },
};
</script>

<template>
<div class="object-detail" :aria-busy="detailState.status === 'loading'">
    <PageHeader :title="context.name || copy.context" :eyebrow="copy.context">
        <dl class="object-detail__metadata">
            <div><dt>{{ $t('context.ID') }}</dt><dd>{{ context.ID ?? ID }}</dd></div>
            <template v-if="detailState.status === 'ready'">
                <div><dt>{{ $t('context.Type') }}</dt><dd>{{ context.type || '—' }}</dd></div>
                <div><dt>{{ $t('context.Host') }}</dt><dd>{{ context.host || '—' }}</dd></div>
            </template>
        </dl>
        <template #actions>
            <RouterLink v-if="detailState.status === 'ready'" class="gpcs-button gpcs-button--secondary" :to="{ name: 'contextUpdate', params: { ID } }">{{ $t('navigation.Edit') }}</RouterLink>
        </template>
    </PageHeader>
    <p v-if="detailState.status === 'loading'" role="status">{{ copy.loading }}</p>
    <StatusNote v-else-if="detailState.status === 'error'" kind="error" :title="copy.error">
        <template #actions><button class="gpcs-button" @click="fetchItem">{{ copy.retry }}</button></template>
    </StatusNote>
    <StatusNote v-else-if="detailState.status === 'empty'" :title="copy.empty" />
    <template v-else-if="detailState.status === 'ready'">
        <SectionNav :items="sections" @select="focusSection" />
        <section id="context-structure" class="object-detail__section" tabindex="-1" aria-labelledby="context-structure-title">
            <h2 id="context-structure-title">{{ copy.structure }}</h2>
            <UnitTree v-if="context.unit" :key="pageGeneration" :root="context.unit" />
            <p v-else class="object-detail__empty">{{ copy.noStructure }}</p>
        </section>
        <section v-if="hasNote" id="context-note" class="object-detail__section" tabindex="-1" aria-labelledby="context-note-title">
            <h2 id="context-note-title">{{ copy.note }}</h2>
            <BiologicalBackground :note="context.note" />
        </section>
        <section id="context-references" class="object-detail__section" tabindex="-1" aria-labelledby="context-references-title">
            <h2 id="context-references-title">{{ copy.references }}</h2>
            <ReferenceList :references="context.references" />
        </section>
        <section id="context-relationships" class="object-detail__section" tabindex="-1" :aria-label="copy.relationships">
            <ContextRelationships :key="ID" :ID="ID" />
        </section>
    </template>
    <div class="object-detail__actions"><button class="gpcs-button gpcs-button--secondary" @click="$router.back()">{{ $t('navigation.Back') }}</button></div>
</div>
</template>
