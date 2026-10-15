<script>
import PageHeader from '@/components/PageHeader.vue';
import SectionNav from '@/components/SectionNav.vue';
import StatusNote from '@/components/StatusNote.vue';
import MeasureCollectionTooltip from '@/components/MeasureCollectionTooltip.vue';
import ReferenceList from '@/components/ReferenceList.vue';
import ContextPreview from '@/components/ContextPreview.vue';
import PartPreview from '@/components/PartPreview.vue';
import { objectDetailPage } from '@/utils/objectDetailPage.js';
import '@/assets/ObjectDetail.css';

export default {
    mixins: [objectDetailPage('experiment')],
    components: { PageHeader, SectionNav, StatusNote, MeasureCollectionTooltip, ReferenceList, ContextPreview, PartPreview },
    computed: {
        experiment() { return this.detailState.item; },
        method() { return this.detailState.method; },
        records() { return Array.isArray(this.experiment.records) ? this.experiment.records : []; },
        conditions() { return Array.isArray(this.experiment.globalEnvironment) ? this.experiment.globalEnvironment : []; },
        sections() { return ['records', 'conditions', 'references'].map(name => ({ id: 'experiment-' + name, label: this.copy[name] })); },
        associationCounts() {
            return {
                records: this.records.length,
                contexts: new Set(this.records.map(record => record.contextID).filter(this.hasObjectID)).size,
                parts: new Set(this.records.flatMap(record => record.partIDs ?? []).filter(this.hasObjectID)).size,
                methods: this.hasObjectID(this.experiment.methodID) ? 1 : 0,
            };
        },
    },
    methods: {
        fetchMethod() { return this.detailLoader.loadMethod(); },
        hidePreviews() { this.$refs.contextPreview?.hide(); this.$refs.partPreview?.hide(); },
        showPreview(event, ID, name) {
            const preview = this.$refs[name];
            const container = this.$refs.recordsContainer;
            if (!preview || !container) return;
            const target = event.currentTarget.getBoundingClientRect();
            const bounds = container.getBoundingClientRect();
            const left = Math.max(0, Math.min(target.left - bounds.left, bounds.width - Math.min(360, bounds.width)));
            preview.show(ID, left, target.bottom - bounds.top + 4);
        },
    },
};
</script>

<template>
<div class="object-detail" :aria-busy="detailState.status === 'loading'">
    <PageHeader :title="experiment.name || copy.experiment" :eyebrow="copy.experiment">
        <dl class="object-detail__metadata">
            <div><dt>{{ $t('experiment.ID') }}</dt><dd>{{ experiment.ID ?? ID }}</dd></div>
            <template v-if="detailState.status === 'ready'">
                <div><dt>{{ $t('experiment.Date') }}</dt><dd>{{ experiment.date || '—' }}</dd></div>
                <div><dt>{{ $t('experiment.Author') }}</dt><dd>{{ experiment.author || '—' }}</dd></div>
            </template>
        </dl>
        <template #actions>
            <RouterLink v-if="detailState.status === 'ready'" class="gpcs-button gpcs-button--secondary" :to="{ name: 'experimentUpdate', params: { ID } }">{{ $t('navigation.Edit') }}</RouterLink>
        </template>
    </PageHeader>
    <p v-if="detailState.status === 'loading'" role="status">{{ copy.loading }}</p>
    <StatusNote v-else-if="detailState.status === 'error'" kind="error" :title="copy.error">
        <template #actions><button class="gpcs-button" @click="fetchItem">{{ copy.retry }}</button></template>
    </StatusNote>
    <StatusNote v-else-if="detailState.status === 'empty'" :title="copy.empty" />
    <template v-else-if="detailState.status === 'ready'">
        <SectionNav :items="sections" @select="focusSection" />
        <section id="experiment-records" class="object-detail__section" tabindex="-1" aria-labelledby="experiment-records-title">
            <h2 id="experiment-records-title">{{ copy.records }}</h2>
            <ul class="object-detail__associations" :aria-label="$t('experiment.Association summary')">
                <li v-for="(count, name) in associationCounts" :key="name">{{ $t('experiment.Association counts.' + name) }}<strong>{{ count }}</strong></li>
            </ul>
            <p class="object-detail__note">{{ $t('experiment.Association note') }}</p>
            <div ref="recordsContainer" class="object-detail__records">
                <div v-if="records.length" class="object-detail__table-scroll" tabindex="0" role="region" :aria-label="copy.records" @scroll="hidePreviews">
                    <table class="object-detail__table">
                        <thead><tr>
                            <th v-for="name in ['Sample ID', 'Name', 'Value', 'Unit', 'Context', 'Part', 'Environment']" :key="name" scope="col">{{ $t('experiment.record.' + name) }}</th>
                        </tr></thead>
                        <tbody>
                            <tr v-for="(record, index) in records" :key="record.ID ?? index">
                                <td>{{ record.sampleID }}</td><td>{{ record.name }}</td><td>{{ record.value }}</td><td>{{ record.unit }}</td>
                                <td><RouterLink v-if="hasObjectID(record.contextID)" :to="{ name: 'context', params: { ID: record.contextID } }" @mouseover="showPreview($event, record.contextID, 'contextPreview')" @mouseleave="$refs.contextPreview?.blur()">{{ record.contextID }}</RouterLink></td>
                                <td><span v-for="(partID, partIndex) in record.partIDs" :key="partIndex"><span v-if="partIndex">, </span><RouterLink v-if="hasObjectID(partID)" :to="{ name: 'part', params: { ID: partID } }" @mouseover="showPreview($event, partID, 'partPreview')" @mouseleave="$refs.partPreview?.blur()">{{ partID }}</RouterLink></span></td>
                                <td><MeasureCollectionTooltip :conditions="record.environment || []" /></td>
                            </tr>
                        </tbody>
                    </table>
                </div>
                <p v-else class="object-detail__empty">{{ copy.noRecords }}</p>
                <ContextPreview :key="'context-' + ID" ref="contextPreview" />
                <PartPreview :key="'part-' + ID" ref="partPreview" />
            </div>
        </section>
        <section id="experiment-conditions" class="object-detail__section" tabindex="-1" aria-labelledby="experiment-conditions-title">
            <h2 id="experiment-conditions-title">{{ copy.conditions }}</h2>
            <div class="object-detail__method" :aria-busy="detailState.methodStatus === 'loading'">
                <h3>{{ copy.method }}</h3>
                <p v-if="detailState.methodStatus === 'loading'" role="status">{{ copy.methodLoading }}</p>
                <StatusNote v-else-if="detailState.methodStatus === 'error'" kind="error" :title="copy.methodError"><template #actions><button class="gpcs-button" @click="fetchMethod">{{ copy.retry }}</button></template></StatusNote>
                <RouterLink v-else-if="method" :to="{ name: 'method', params: { ID: experiment.methodID } }">{{ method.name || experiment.methodID }}</RouterLink>
                <p v-else class="object-detail__empty">{{ hasObjectID(experiment.methodID) ? copy.methodUnavailable : copy.methodMissing }}</p>
            </div>
            <dl v-if="conditions.length" class="object-detail__conditions">
                <div v-for="(measure, index) in conditions" :key="index"><dt>{{ measure.name }}</dt><dd>{{ measure.value }} <span v-if="measure.unit">{{ measure.unit }}</span></dd></div>
            </dl>
            <p v-else class="object-detail__empty">{{ copy.noConditions }}</p>
        </section>
        <section id="experiment-references" class="object-detail__section" tabindex="-1" aria-labelledby="experiment-references-title">
            <h2 id="experiment-references-title">{{ copy.references }}</h2>
            <ReferenceList :references="experiment.references" />
        </section>
    </template>
    <div class="object-detail__actions"><button class="gpcs-button gpcs-button--secondary" @click="$router.back()">{{ $t('navigation.Back') }}</button></div>
</div>
</template>
