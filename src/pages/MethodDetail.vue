<script>
import PageHeader from '@/components/PageHeader.vue';
import SectionNav from '@/components/SectionNav.vue';
import StatusNote from '@/components/StatusNote.vue';
import OperationView from '@/components/OperationView.vue';
import ReferenceList from '@/components/ReferenceList.vue';
import BaseDrawer from '@/components/BaseDrawer.vue';
import MethodSelectionExport from '@/components/MethodSelectionExport.vue';
import { objectDetailPage } from '@/utils/objectDetailPage.js';
import '@/assets/ObjectDetail.css';

export default {
    mixins: [objectDetailPage('method')],
    components: { PageHeader, SectionNav, StatusNote, OperationView, ReferenceList, BaseDrawer, MethodSelectionExport },
    data() { return { exportOpen: false }; },
    methods: { hidePreviews() { this.exportOpen = false; } },
    computed: {
        method() { return this.detailState.item; },
        sections() { return ['steps', 'references'].map(name => ({ id: 'method-' + name, label: this.copy[name] })); },
        hasSteps() { return this.method.operations && Object.keys(this.method.operations).length > 0; },
    },
};
</script>

<template>
<div class="object-detail" :aria-busy="detailState.status === 'loading'">
    <PageHeader :title="method.name || copy.method" :eyebrow="copy.method">
        <dl class="object-detail__metadata">
            <div><dt>{{ $t('method.ID') }}</dt><dd>{{ method.ID ?? ID }}</dd></div>
            <template v-if="detailState.status === 'ready'">
                <div><dt>{{ $t('method.Date') }}</dt><dd>{{ method.date || '—' }}</dd></div>
                <div><dt>{{ $t('method.Author') }}</dt><dd>{{ method.author || '—' }}</dd></div>
            </template>
        </dl>
        <template #actions>
            <button v-if="detailState.status === 'ready'" class="gpcs-button" @click="exportOpen = true" data-testid="export-method">{{ $t('methodExport.Export method') }}</button>
            <RouterLink v-if="detailState.status === 'ready'" class="gpcs-button gpcs-button--secondary" :to="{ name: 'methodUpdate', params: { ID } }">{{ $t('navigation.Edit') }}</RouterLink>
        </template>
    </PageHeader>
    <p v-if="detailState.status === 'loading'" role="status">{{ copy.loading }}</p>
    <StatusNote v-else-if="detailState.status === 'error'" kind="error" :title="copy.error">
        <template #actions><button class="gpcs-button" @click="fetchItem">{{ copy.retry }}</button></template>
    </StatusNote>
    <StatusNote v-else-if="detailState.status === 'empty'" :title="copy.empty" />
    <template v-else-if="detailState.status === 'ready'">
        <SectionNav :items="sections" @select="focusSection" />
        <section id="method-steps" class="object-detail__section" tabindex="-1" aria-labelledby="method-steps-title">
            <h2 id="method-steps-title">{{ copy.steps }}</h2>
            <OperationView v-if="hasSteps" :operations="method.operations" />
            <p v-else class="object-detail__empty">{{ copy.noSteps }}</p>
        </section>
        <section id="method-references" class="object-detail__section" tabindex="-1" aria-labelledby="method-references-title">
            <h2 id="method-references-title">{{ copy.references }}</h2>
            <ReferenceList :references="method.references" />
        </section>
    </template>
    <div class="object-detail__actions"><button class="gpcs-button gpcs-button--secondary" @click="$router.back()">{{ $t('navigation.Back') }}</button></div>
    <BaseDrawer :open="exportOpen" :title="$t('methodExport.Export method')" @close="exportOpen = false">
        <MethodSelectionExport v-if="exportOpen" :root-method-i-ds="[ID]" />
    </BaseDrawer>
</div>
</template>
