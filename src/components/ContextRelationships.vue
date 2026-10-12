<script>
import axios from 'axios';

import '@/assets/ContextRelationships.css';
import {
    assessContextRelationshipHealth,
} from '@/utils/gpcsRelationshipHealth.js';
import {
    selectContextRelationships,
} from '@/utils/gpcsRelationshipIndex.js';
import {
    gpcsRelationshipSession,
} from '@/utils/gpcsRelationshipSession.js';

const EMPTY_RELATIONSHIPS = Object.freeze({
    contextID: null,
    context: null,
    structuralParts: [],
    records: [],
    experiments: [],
    methods: [],
    recordParts: [],
});

const EMPTY_HEALTH = Object.freeze({
    status: 'empty',
    currentContextFailed: false,
    affectedEvidenceCount: 0,
    affectedStructuralPartCount: 0,
    affectedRecordPartCount: 0,
    affectedRelationshipCount: 0,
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
    props: {
        ID: {
            type: String,
            required: true,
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
                return this.$t('contextRelationships.states.loaded');
            return this.$t(
                `contextRelationships.states.${this.sessionState.status}`,
            );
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
            return selectContextRelationships(
                this.sessionState.result.index,
                this.ID,
            );
        },
        health() {
            if (!this.hasResult)
                return EMPTY_HEALTH;
            return assessContextRelationshipHealth({
                contextID: this.ID,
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
                if (error?.name !== 'AbortError') {
                    console.error(
                        'Failed to load Context relationships:',
                        error,
                    );
                }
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
            return evidence.record.recordID ??
                `#${evidence.record.recordIndex}`;
        },
        measurementLabel(record) {
            return [record.name, record.value, record.unit]
                .filter(value =>
                    value !== '' &&
                    value !== null &&
                    value !== undefined)
                .join(' ');
        },
        recordPartLinks(evidence) {
            return this.relationships.recordParts.filter(item =>
                item.recordKeys.includes(evidence.key));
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
<section class="detail-section context-relationships">
    <div class="detail-sectionHeader">
        <div>
            <h3>{{ $t('contextRelationships.Title') }}</h3>
            <p class="context-relationships-summary">
                {{ $t('contextRelationships.Summary') }}
            </p>
        </div>
        <div class="context-relationships-actions">
            <button
                v-if="sessionState.status === 'idle'"
                @click="loadRelationships">
                {{ $t('contextRelationships.Load') }}
            </button>
            <button v-if="isLoading" @click="cancelLoad">
                {{ $t('contextRelationships.Cancel') }}
            </button>
            <button
                v-if="['cancelled', 'failed'].includes(sessionState.status)"
                @click="reloadRelationships">
                {{ $t('contextRelationships.Retry') }}
            </button>
        </div>
    </div>

    <div class="detail-sectionBody" aria-live="polite">
        <div class="context-relationships-status">
            <span>{{ $t('contextRelationships.Status') }}</span>
            <strong>{{ statusLabel }}</strong>
        </div>

        <div v-if="isLoading" class="context-relationships-progress">
            <progress :value="progressValue" :max="progressMax"></progress>
            <span>{{ progressLabel }}</span>
        </div>

        <p
            v-if="sessionState.status === 'cancelled'"
            class="context-relationships-notice">
            {{ $t('contextRelationships.Cancelled') }}
        </p>
        <p
            v-if="sessionState.status === 'failed'"
            class="context-relationships-notice context-relationships-error">
            {{ $t('contextRelationships.Failed', { message: errorMessage }) }}
        </p>

        <template v-if="hasResult">
            <div class="context-relationships-snapshot">
                <span>
                    {{ $t('contextRelationships.Snapshot time', {
                        time: formatTime(sessionState.result.loadedAt),
                    }) }}
                </span>
            </div>

            <div
                class="context-relationships-currentStatus"
                :class="`context-relationships-currentStatus-${health.status}`">
                <strong>
                    {{ $t(`contextRelationships.health.${health.status}`) }}
                </strong>
                <span>
                    {{ $t('contextRelationships.Current relationship summary', {
                        structuralParts: relationships.structuralParts.length,
                        records: relationships.records.length,
                        experiments: relationships.experiments.length,
                        methods: relationships.methods.length,
                        recordParts: relationships.recordParts.length,
                    }) }}
                </span>
            </div>

            <p
                v-if="health.status === 'affected'"
                class="context-relationships-notice context-relationships-warning">
                <template v-if="health.currentContextFailed">
                    {{ $t(
                        'contextRelationships.Current Context failed explanation',
                    ) }}
                </template>
                <template v-else>
                    {{ $t(
                        'contextRelationships.Current relationships affected explanation',
                        { count: health.affectedRelationshipCount },
                    ) }}
                </template>
            </p>

            <div
                v-if="health.hasCoverageWarning"
                class="context-relationships-coverage">
                <strong>{{ $t('contextRelationships.Coverage title') }}</strong>
                <p>
                    {{ $t('contextRelationships.Coverage warning', {
                        unique: health.uniqueFailureCount,
                        issues: health.issueCount,
                    }) }}
                </p>
                <p>
                    {{ $t('contextRelationships.Coverage counts', {
                        experimentsLoaded: health.coverage.experiments.loaded,
                        experimentsRequested:
                            health.coverage.experiments.requested,
                        contextsLoaded: health.coverage.contexts.loaded,
                        contextsRequested: health.coverage.contexts.requested,
                        methodsLoaded: health.coverage.methods.loaded,
                        methodsRequested: health.coverage.methods.requested,
                        partsLoaded: health.coverage.parts.loaded,
                        partsRequested: health.coverage.parts.requested,
                    }) }}
                </p>
                <p v-if="health.contextCoverageIncomplete">
                    {{ $t('contextRelationships.Context coverage warning') }}
                </p>
            </div>

            <section class="context-relationships-group">
                <h4>
                    {{ $t('contextRelationships.Structural parts') }}
                    ({{ relationships.structuralParts.length }})
                </h4>
                <p
                    v-if="relationships.structuralParts.length === 0"
                    class="detail-emptyState">
                    {{ $t('contextRelationships.No structural parts') }}
                </p>
                <div v-else class="table-scroll">
                    <table>
                        <thead>
                            <tr>
                                <th>{{ $t('contextRelationships.Part') }}</th>
                                <th>
                                    {{ $t('contextRelationships.Functionality') }}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr
                                v-for="item in relationships.structuralParts"
                                :key="item.partID">
                                <td>
                                    <RouterLink
                                        v-if="item.part"
                                        :to="{
                                            name: 'part',
                                            params: { ID: item.partID },
                                        }">
                                        {{ item.part.name || item.partID }}
                                    </RouterLink>
                                    <span v-else>
                                        {{ item.partID }}
                                        —
                                        {{ $t(
                                            'contextRelationships.Missing entity',
                                        ) }}
                                    </span>
                                </td>
                                <td>{{ item.part?.functionality || '—' }}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </section>

            <section class="context-relationships-group">
                <h4>
                    {{ $t('contextRelationships.Usage records') }}
                    ({{ relationships.records.length }})
                </h4>
                <p
                    v-if="relationships.records.length === 0"
                    class="detail-emptyState">
                    {{ $t('contextRelationships.No usage records') }}
                </p>
                <div v-else class="table-scroll">
                    <table class="context-relationships-recordTable">
                        <thead>
                            <tr>
                                <th>
                                    {{ $t('contextRelationships.Experiment') }}
                                </th>
                                <th>{{ $t('contextRelationships.Record') }}</th>
                                <th>
                                    {{ $t('contextRelationships.Measurement') }}
                                </th>
                                <th>{{ $t('contextRelationships.Method') }}</th>
                                <th>
                                    {{ $t('contextRelationships.Record parts') }}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr
                                v-for="item in relationships.records"
                                :key="item.key">
                                <td>
                                    <RouterLink
                                        v-if="item.experiment"
                                        :to="{
                                            name: 'experiment',
                                            params: { ID: item.experimentID },
                                        }">
                                        {{
                                            item.experiment.name ||
                                            item.experimentID
                                        }}
                                    </RouterLink>
                                    <span v-else>
                                        {{ $t(
                                            'contextRelationships.Missing entity',
                                        ) }}
                                    </span>
                                </td>
                                <td>{{ recordLabel(item) }}</td>
                                <td>{{ measurementLabel(item.record) }}</td>
                                <td>
                                    <RouterLink
                                        v-if="item.method"
                                        :to="{
                                            name: 'method',
                                            params: { ID: item.methodID },
                                        }">
                                        {{ item.method.name || item.methodID }}
                                    </RouterLink>
                                    <span v-else-if="item.methodID">
                                        {{ $t(
                                            'contextRelationships.Missing entity',
                                        ) }}
                                    </span>
                                    <span v-else>—</span>
                                </td>
                                <td>
                                    <span
                                        v-if="recordPartLinks(item).length === 0">
                                        —
                                    </span>
                                    <span
                                        v-else
                                        class="context-relationships-recordParts">
                                        <template
                                            v-for="partLink in recordPartLinks(item)"
                                            :key="partLink.partID">
                                            <RouterLink
                                                v-if="partLink.part"
                                                :to="{
                                                    name: 'part',
                                                    params: {
                                                        ID: partLink.partID,
                                                    },
                                                }">
                                                {{
                                                    partLink.part.name ||
                                                    partLink.partID
                                                }}
                                            </RouterLink>
                                            <span v-else>
                                                {{ partLink.partID }}
                                                —
                                                {{ $t(
                                                    'contextRelationships.Missing entity',
                                                ) }}
                                            </span>
                                        </template>
                                    </span>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </section>

            <div class="context-relationships-entityGrid">
                <section class="context-relationships-group">
                    <h4>
                        {{ $t('contextRelationships.Related experiments') }}
                        ({{ relationships.experiments.length }})
                    </h4>
                    <p
                        v-if="relationships.experiments.length === 0"
                        class="detail-emptyState">
                        {{ $t('contextRelationships.No related experiments') }}
                    </p>
                    <ul v-else class="context-relationships-entityList">
                        <li
                            v-for="item in relationships.experiments"
                            :key="item.experimentID">
                            <RouterLink
                                v-if="item.experiment"
                                :to="{
                                    name: 'experiment',
                                    params: { ID: item.experimentID },
                                }">
                                {{
                                    item.experiment.name ||
                                    item.experimentID
                                }}
                            </RouterLink>
                            <span v-else>
                                {{ item.experimentID }}
                                —
                                {{ $t(
                                    'contextRelationships.Missing entity',
                                ) }}
                            </span>
                            <span>
                                {{ $t('contextRelationships.Record count', {
                                    count: item.recordKeys.length,
                                }) }}
                            </span>
                        </li>
                    </ul>
                </section>

                <section class="context-relationships-group">
                    <h4>
                        {{ $t('contextRelationships.Related methods') }}
                        ({{ relationships.methods.length }})
                    </h4>
                    <p
                        v-if="relationships.methods.length === 0"
                        class="detail-emptyState">
                        {{ $t('contextRelationships.No related methods') }}
                    </p>
                    <ul v-else class="context-relationships-entityList">
                        <li
                            v-for="item in relationships.methods"
                            :key="item.methodID">
                            <RouterLink
                                v-if="item.method"
                                :to="{
                                    name: 'method',
                                    params: { ID: item.methodID },
                                }">
                                {{ item.method.name || item.methodID }}
                            </RouterLink>
                            <span v-else>
                                {{ item.methodID }}
                                —
                                {{ $t(
                                    'contextRelationships.Missing entity',
                                ) }}
                            </span>
                            <span>
                                {{ $t('contextRelationships.Record count', {
                                    count: item.recordKeys.length,
                                }) }}
                            </span>
                        </li>
                    </ul>
                </section>
            </div>
        </template>
    </div>
</section>
</template>
