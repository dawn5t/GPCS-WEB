<script>
import axios from 'axios';

import '@/assets/PartRelationships.css';
import { selectPartRelationships } from '@/utils/gpcsRelationshipIndex.js';
import { gpcsRelationshipSession } from '@/utils/gpcsRelationshipSession.js';

const EMPTY_RELATIONSHIPS = Object.freeze({
    partID: null,
    directRecords: [],
    structuralContexts: [],
    contextExpandedRecords: [],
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
        failureCount() {
            const failures = this.sessionState.result?.manifest?.failures ?? {};
            return Object.values(failures).reduce(
                (total, items) => total + (Array.isArray(items) ? items.length : 0),
                0,
            );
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
                <span v-if="failureCount > 0">
                    {{ $t('partRelationships.Failure count', {
                        count: failureCount,
                    }) }}
                </span>
            </div>
            <p
                v-if="sessionState.status === 'ready-incomplete'"
                class="part-relationships-notice part-relationships-warning">
                {{ $t('partRelationships.Snapshot incomplete') }}
            </p>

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
