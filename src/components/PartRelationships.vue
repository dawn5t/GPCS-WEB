<script>
import axios from 'axios';

import '@/assets/PartRelationships.css';
import PartSelectionExport from '@/components/PartSelectionExport.vue';
import { assessPartRelationshipHealth } from '@/utils/gpcsRelationshipHealth.js';
import { selectPartRelationships } from '@/utils/gpcsRelationshipIndex.js';
import { gpcsRelationshipSession } from '@/utils/gpcsRelationshipSession.js';

const EMPTY_RELATIONSHIPS = Object.freeze({
    partID: null,
    directRecords: [],
    structuralContexts: [],
    contextExpandedRecords: [],
});

const EMPTY_HEALTH = Object.freeze({
    status: 'empty',
    currentPartFailed: false,
    affectedEvidenceCount: 0,
    issueCount: 0,
    uniqueFailureCount: 0,
    hasCoverageWarning: false,
    contextCoverageIncomplete: false,
    coverage: {
        experiments: { loaded: 0, requested: 0 },
        contexts: { loaded: 0, requested: 0 },
        methods: { loaded: 0, requested: 0 },
        parts: { loaded: 0, requested: 0 },
    },
});

export default {
    components: {
        PartSelectionExport,
    },
    props: {
        ID: {
            type: String,
            required: true,
        },
        part: {
            type: Object,
            default: () => ({}),
        },
    },
    data() {
        return {
            sessionState: gpcsRelationshipSession.getState(),
            unsubscribe: null,
        };
    },
    computed: {
        statusLabel() {
            if (this.hasResult)
                return this.$t('partRelationships.states.loaded');
            return this.$t(`partRelationships.states.${this.sessionState.status}`);
        },
        isLoading() {
            return this.sessionState.status === 'loading';
        },
        hasResult() {
            return Boolean(this.sessionState.result);
        },
        relationships() {
            if (!this.hasResult)
                return EMPTY_RELATIONSHIPS;
            return selectPartRelationships(this.sessionState.result.index, this.ID);
        },
        health() {
            if (!this.hasResult)
                return EMPTY_HEALTH;
            return assessPartRelationshipHealth({
                partID: this.ID,
                relationships: this.relationships,
                index: this.sessionState.result.index,
                manifest: this.sessionState.result.manifest,
            });
        },
        progressMax() {
            return this.sessionState.progress.total > 0
                ? this.sessionState.progress.total
                : 1;
        },
        progressValue() {
            return Math.min(
                this.sessionState.progress.completed,
                this.progressMax,
            );
        },
        progressLabel() {
            const progress = this.sessionState.progress;
            const stageKey = `dataExport.stages.${progress.stage}`;
            const stage = this.$te(stageKey)
                ? this.$t(stageKey)
                : progress.stage;
            if (progress.total > 0)
                return `${stage} ${progress.completed}/${progress.total}`;
            return stage || this.statusLabel;
        },
        errorMessage() {
            return this.sessionState.error?.message ??
                String(this.sessionState.error ?? '');
        },
    },
    mounted() {
        this.unsubscribe = gpcsRelationshipSession.subscribe(state => {
            this.sessionState = state;
        });
    },
    beforeUnmount() {
        this.unsubscribe?.();
    },
    methods: {
        async loadRelationships() {
            try {
                await gpcsRelationshipSession.load({ client: axios });
            } catch (error) {
                if (error?.name !== 'AbortError')
                    console.error('Failed to load Part relationships:', error);
            }
        },
        cancelLoad() {
            gpcsRelationshipSession.cancel();
        },
        async reloadRelationships() {
            gpcsRelationshipSession.reset();
            await this.loadRelationships();
        },
        recordLabel(evidence) {
            return evidence.record.recordID ?? `#${evidence.record.recordIndex}`;
        },
        measurementLabel(record) {
            return [record.name, record.value, record.unit]
                .filter(value => value !== '' && value !== null && value !== undefined)
                .join(' ');
        },
        formatTime(value) {
            const date = new Date(value);
            if (Number.isNaN(date.getTime()))
                return value;
            return new Intl.DateTimeFormat(this.$i18n.locale, {
                dateStyle: 'medium',
                timeStyle: 'medium',
            }).format(date);
        },
    },
};
</script>

<template>
<section class="detail-section part-relationships">
    <div class="detail-sectionHeader">
        <div>
            <h3>{{ $t('partRelationships.Title') }}</h3>
            <p class="part-relationships-summary">
                {{ $t('partRelationships.Summary') }}
            </p>
        </div>
        <div class="part-relationships-actions">
            <button v-if="sessionState.status === 'idle'" @click="loadRelationships">
                {{ $t('partRelationships.Load') }}
            </button>
            <button v-if="isLoading" @click="cancelLoad">
                {{ $t('partRelationships.Cancel') }}
            </button>
            <button
                v-if="['cancelled', 'failed'].includes(sessionState.status)"
                @click="reloadRelationships">
                {{ $t('partRelationships.Retry') }}
            </button>
        </div>
    </div>

    <div class="detail-sectionBody" aria-live="polite">
        <div class="part-relationships-status">
            <span>{{ $t('partRelationships.Status') }}</span>
            <strong>{{ statusLabel }}</strong>
        </div>

        <div v-if="isLoading" class="part-relationships-progress">
            <progress :value="progressValue" :max="progressMax"></progress>
            <span>{{ progressLabel }}</span>
        </div>

        <p
            v-if="sessionState.status === 'cancelled'"
            class="part-relationships-notice">
            {{ $t('partRelationships.Cancelled') }}
        </p>
        <p
            v-if="sessionState.status === 'failed'"
            class="part-relationships-notice part-relationships-error">
            {{ $t('partRelationships.Failed', { message: errorMessage }) }}
        </p>

        <template v-if="hasResult">
            <div class="part-relationships-snapshot">
                <span>
                    {{ $t('partRelationships.Snapshot time', {
                        time: formatTime(sessionState.result.loadedAt),
                    }) }}
                </span>
            </div>

            <div
                class="part-relationships-currentStatus"
                :class="`part-relationships-currentStatus-${health.status}`">
                <strong>{{ $t(`partRelationships.health.${health.status}`) }}</strong>
                <span>
                    {{ $t('partRelationships.Current relationship summary', {
                        direct: relationships.directRecords.length,
                        contexts: relationships.structuralContexts.length,
                        expanded: relationships.contextExpandedRecords.length,
                    }) }}
                </span>
            </div>
            <p
                v-if="health.status === 'affected'"
                class="part-relationships-notice part-relationships-warning">
                <template v-if="health.currentPartFailed">
                    {{ $t('partRelationships.Current Part failed explanation') }}
                </template>
                <template v-else>
                    {{ $t('partRelationships.Current evidence affected explanation', {
                        count: health.affectedEvidenceCount,
                    }) }}
                </template>
            </p>
            <div
                v-if="health.hasCoverageWarning"
                class="part-relationships-coverage">
                <strong>{{ $t('partRelationships.Coverage title') }}</strong>
                <p>
                    {{ $t('partRelationships.Coverage warning', {
                        unique: health.uniqueFailureCount,
                        issues: health.issueCount,
                    }) }}
                </p>
                <p>
                    {{ $t('partRelationships.Coverage counts', {
                        experimentsLoaded: health.coverage.experiments.loaded,
                        experimentsRequested: health.coverage.experiments.requested,
                        contextsLoaded: health.coverage.contexts.loaded,
                        contextsRequested: health.coverage.contexts.requested,
                        methodsLoaded: health.coverage.methods.loaded,
                        methodsRequested: health.coverage.methods.requested,
                        partsLoaded: health.coverage.parts.loaded,
                        partsRequested: health.coverage.parts.requested,
                    }) }}
                </p>
                <p v-if="health.contextCoverageIncomplete">
                    {{ $t('partRelationships.Context coverage warning') }}
                </p>
            </div>

            <PartSelectionExport
                :rootPartIDs="[ID]"
                :rootParts="part?.ID ? [part] : []" />

            <section class="part-relationships-group">
                <h4>
                    {{ $t('partRelationships.Direct records') }}
                    ({{ relationships.directRecords.length }})
                </h4>
                <p
                    v-if="relationships.directRecords.length === 0"
                    class="detail-emptyState">
                    {{ $t('partRelationships.No direct records') }}
                </p>
                <div v-else class="table-scroll">
                    <table>
                        <thead>
                            <tr>
                                <th>{{ $t('partRelationships.Experiment') }}</th>
                                <th>{{ $t('partRelationships.Record') }}</th>
                                <th>{{ $t('partRelationships.Measurement') }}</th>
                                <th>{{ $t('partRelationships.Context') }}</th>
                                <th>{{ $t('partRelationships.Method') }}</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="item in relationships.directRecords" :key="item.key">
                                <td>
                                    <RouterLink
                                        v-if="item.experiment"
                                        :to="{ name: 'experiment', params: { ID: item.experimentID } }">
                                        {{ item.experiment.name || item.experimentID }}
                                    </RouterLink>
                                    <span v-else>{{ $t('partRelationships.Missing entity') }}</span>
                                </td>
                                <td>{{ recordLabel(item) }}</td>
                                <td>{{ measurementLabel(item.record) }}</td>
                                <td>
                                    <RouterLink
                                        v-if="item.context"
                                        :to="{ name: 'context', params: { ID: item.contextID } }">
                                        {{ item.context.name || item.contextID }}
                                    </RouterLink>
                                    <span v-else>{{ $t('partRelationships.Missing entity') }}</span>
                                </td>
                                <td>
                                    <RouterLink
                                        v-if="item.method"
                                        :to="{ name: 'method', params: { ID: item.methodID } }">
                                        {{ item.method.name || item.methodID }}
                                    </RouterLink>
                                    <span v-else>{{ $t('partRelationships.Missing entity') }}</span>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </section>

            <section class="part-relationships-group">
                <h4>
                    {{ $t('partRelationships.Structural contexts') }}
                    ({{ relationships.structuralContexts.length }})
                </h4>
                <p
                    v-if="relationships.structuralContexts.length === 0"
                    class="detail-emptyState">
                    {{ $t('partRelationships.No structural contexts') }}
                </p>
                <ul v-else class="part-relationships-contexts">
                    <li
                        v-for="context in relationships.structuralContexts"
                        :key="context.ID">
                        <RouterLink
                            :to="{ name: 'context', params: { ID: context.ID } }">
                            {{ context.name || context.ID }}
                        </RouterLink>
                        <span>{{ context.type }}</span>
                        <span>{{ context.host }}</span>
                    </li>
                </ul>
            </section>

            <details class="part-relationships-group part-relationships-expanded">
                <summary>
                    {{ $t('partRelationships.Expanded records') }}
                    ({{ relationships.contextExpandedRecords.length }})
                </summary>
                <p class="part-relationships-summary">
                    {{ $t('partRelationships.Expanded explanation') }}
                </p>
                <p
                    v-if="relationships.contextExpandedRecords.length === 0"
                    class="detail-emptyState">
                    {{ $t('partRelationships.No expanded records') }}
                </p>
                <div v-else class="table-scroll">
                    <table>
                        <thead>
                            <tr>
                                <th>{{ $t('partRelationships.Experiment') }}</th>
                                <th>{{ $t('partRelationships.Record') }}</th>
                                <th>{{ $t('partRelationships.Measurement') }}</th>
                                <th>{{ $t('partRelationships.Context') }}</th>
                                <th>{{ $t('partRelationships.Method') }}</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr
                                v-for="item in relationships.contextExpandedRecords"
                                :key="item.key">
                                <td>
                                    <RouterLink
                                        v-if="item.experiment"
                                        :to="{ name: 'experiment', params: { ID: item.experimentID } }">
                                        {{ item.experiment.name || item.experimentID }}
                                    </RouterLink>
                                    <span v-else>{{ $t('partRelationships.Missing entity') }}</span>
                                </td>
                                <td>{{ recordLabel(item) }}</td>
                                <td>{{ measurementLabel(item.record) }}</td>
                                <td>
                                    <RouterLink
                                        v-if="item.context"
                                        :to="{ name: 'context', params: { ID: item.contextID } }">
                                        {{ item.context.name || item.contextID }}
                                    </RouterLink>
                                    <span v-else>{{ $t('partRelationships.Missing entity') }}</span>
                                </td>
                                <td>
                                    <RouterLink
                                        v-if="item.method"
                                        :to="{ name: 'method', params: { ID: item.methodID } }">
                                        {{ item.method.name || item.methodID }}
                                    </RouterLink>
                                    <span v-else>{{ $t('partRelationships.Missing entity') }}</span>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </details>
        </template>
    </div>
</section>
</template>
