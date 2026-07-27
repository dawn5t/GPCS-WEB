<script>
import axios from 'axios';

import '@/assets/PartSelectionExport.css';
import {
    buildContextExportSelection,
} from '@/utils/gpcsContextExportSelection.js';
import {
    resolveContextSelectionRoots,
} from '@/utils/gpcsContextSelectionRoots.js';
import {
    buildManifest,
    createExportArchive,
} from '@/utils/gpcsExportFiles.js';
import {
    gpcsRelationshipSession,
} from '@/utils/gpcsRelationshipSession.js';

const COUNT_NAMES = Object.freeze([
    'parts',
    'sequences',
    'records',
    'experiments',
    'contexts',
    'methods',
]);

function createRootOnlySnapshot(startedAt) {
    return {
        source: globalThis.location?.origin ?? '',
        startedAt,
        finishedAt: new Date().toISOString(),
        settings: {
            relationshipScan: false,
        },
        pagination: {},
        failures: {
            experimentList: [],
            experiments: [],
            contextList: [],
            contexts: [],
            recordContexts: [],
            methods: [],
            parts: [],
            sequences: [],
        },
        logs: [
            'Context selection export prepared without a relationship scan',
        ],
    };
}

export default {
    props: {
        rootContextIDs: {
            type: Array,
            required: true,
        },
        rootContexts: {
            type: Array,
            default: () => [],
        },
    },
    data() {
        return {
            sessionState: gpcsRelationshipSession.getState(),
            unsubscribe: null,
            rootController: null,
            includeRelatedData: true,
            selection: null,
            rootFailures: [],
            state: 'idle',
            errorMessage: '',
            packagingPercent: 0,
            downloadUrl: '',
            downloadFileName: '',
        };
    },
    computed: {
        rootSignature() {
            return [...new Set(this.rootContextIDs.map(String))]
                .sort()
                .join('|');
        },
        isPreparing() {
            return this.state === 'scanning' || this.state === 'resolving';
        },
        hasPreview() {
            return Boolean(this.selection);
        },
        countNames() {
            return COUNT_NAMES;
        },
        previewManifest() {
            if (!this.selection)
                return null;
            if (this.includeRelatedData && !this.sessionState.result)
                return null;
            return buildManifest(this.selection.snapshot, {
                scope: this.selection.scope,
                relationshipCoverage: this.includeRelatedData
                    ? this.sessionState.result.manifest
                    : null,
            });
        },
        scopeIncomplete() {
            return this.previewManifest?.scope?.dataStatus === 'INCOMPLETE';
        },
        coverageIncomplete() {
            return this.includeRelatedData &&
                this.sessionState.result?.manifest?.status === 'INCOMPLETE';
        },
        scopeDescription() {
            return this.includeRelatedData
                ? this.$t('contextSelectionExport.Related mode')
                : this.$t('contextSelectionExport.Root only mode');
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
            if (this.state === 'resolving')
                return this.$t('contextSelectionExport.Resolving roots');
            const progress = this.sessionState.progress;
            const stageKey = `dataExport.stages.${progress.stage}`;
            const stage = this.$te(stageKey)
                ? this.$t(stageKey)
                : progress.stage;
            if (progress.total > 0)
                return `${stage} ${progress.completed}/${progress.total}`;
            return stage || this.$t('contextSelectionExport.Preparing scan');
        },
    },
    watch: {
        rootSignature() {
            this.clearPreview();
        },
        includeRelatedData() {
            this.clearPreview();
        },
    },
    mounted() {
        this.unsubscribe = gpcsRelationshipSession.subscribe(state => {
            this.sessionState = state;
        });
    },
    beforeUnmount() {
        this.unsubscribe?.();
        this.rootController?.abort();
        this.clearDownload();
    },
    methods: {
        clearDownload() {
            if (this.downloadUrl)
                URL.revokeObjectURL(this.downloadUrl);
            this.downloadUrl = '';
            this.downloadFileName = '';
        },
        clearPreview() {
            if (this.state === 'scanning')
                gpcsRelationshipSession.cancel();
            this.rootController?.abort();
            this.rootController = null;
            this.clearDownload();
            this.selection = null;
            this.rootFailures = [];
            this.errorMessage = '';
            this.packagingPercent = 0;
            this.state = 'idle';
        },
        cancelPreparation() {
            if (this.state === 'scanning')
                gpcsRelationshipSession.cancel();
            this.rootController?.abort();
        },
        async preparePreview() {
            if (this.rootContextIDs.length === 0)
                return;
            this.clearDownload();
            this.errorMessage = '';
            this.rootFailures = [];
            this.selection = null;
            try {
                const startedAt = new Date().toISOString();
                let sessionResult = null;
                if (this.includeRelatedData) {
                    this.state = 'scanning';
                    sessionResult = await gpcsRelationshipSession.load({
                        client: axios,
                    });
                }

                this.state = 'resolving';
                this.rootController = new AbortController();
                const roots = await resolveContextSelectionRoots({
                    snapshot: sessionResult?.snapshot,
                    rootContextIDs: this.rootContextIDs,
                    suppliedContexts: this.rootContexts,
                    client: axios,
                    signal: this.rootController.signal,
                });
                this.rootFailures = roots.failures;
                if (roots.failures.length > 0) {
                    throw new Error(
                        this.$t('contextSelectionExport.Root failure'),
                    );
                }

                const sourceSnapshot = sessionResult?.snapshot ??
                    createRootOnlySnapshot(startedAt);
                this.selection = buildContextExportSelection({
                    snapshot: sourceSnapshot,
                    index: sessionResult?.index,
                    rootContextIDs: this.rootContextIDs,
                    rootContexts: roots.contexts,
                    includeRelatedData: this.includeRelatedData,
                });
                this.state = 'preview';
            } catch (error) {
                if (error?.name === 'AbortError') {
                    this.state = 'idle';
                    return;
                }
                this.state = 'failed';
                this.errorMessage = error?.message ?? String(error);
            } finally {
                this.rootController = null;
            }
        },
        async createArchive() {
            if (!this.selection)
                return;
            if (this.includeRelatedData && !this.sessionState.result)
                return;
            this.clearDownload();
            this.errorMessage = '';
            this.state = 'packaging';
            this.packagingPercent = 0;
            try {
                const result = await createExportArchive(
                    this.selection.snapshot,
                    {
                        scope: this.selection.scope,
                        relationshipCoverage: this.includeRelatedData
                            ? this.sessionState.result.manifest
                            : null,
                        onProgress: percent => {
                            this.packagingPercent = Math.round(percent);
                        },
                    },
                );
                this.downloadUrl = URL.createObjectURL(result.data);
                this.downloadFileName = result.fileName;
                this.state = 'ready';
            } catch (error) {
                this.state = 'failed';
                this.errorMessage = error?.message ?? String(error);
            }
        },
        resetPreview() {
            this.clearPreview();
        },
    },
};
</script>

<template>
<section
    class="part-selectionExport context-selectionExport"
    aria-live="polite">
    <div class="part-selectionExport-header">
        <div>
            <h4>{{ $t('contextSelectionExport.Title') }}</h4>
            <p>{{ $t('contextSelectionExport.Selected roots', {
                count: rootContextIDs.length,
            }) }}</p>
        </div>
        <button
            v-if="state === 'idle' || (state === 'failed' && !hasPreview)"
            type="button"
            class="part-selectionExport-primary"
            :disabled="rootContextIDs.length === 0"
            @click="preparePreview">
            {{ $t('contextSelectionExport.Preview') }}
        </button>
    </div>

    <div class="part-selectionExport-options">
        <label class="part-selectionExport-option">
            <input
                v-model="includeRelatedData"
                type="checkbox"
                :disabled="isPreparing || state === 'packaging'" />
            <span>
                <strong>
                    {{ $t('contextSelectionExport.Include related') }}
                </strong>
                <small>
                    {{ $t('contextSelectionExport.Related explanation') }}
                </small>
            </span>
        </label>
    </div>

    <div v-if="isPreparing" class="part-selectionExport-progress">
        <progress :value="progressValue" :max="progressMax"></progress>
        <p>{{ progressLabel }}</p>
        <button type="button" @click="cancelPreparation">
            {{ $t('contextSelectionExport.Cancel') }}
        </button>
    </div>

    <div
        v-if="state === 'failed'"
        class="part-selectionExport-notice part-selectionExport-error">
        {{ $t('contextSelectionExport.Failed', { message: errorMessage }) }}
    </div>

    <ul v-if="rootFailures.length > 0" class="part-selectionExport-failures">
        <li v-for="failure in rootFailures" :key="failure.ID">
            {{ $t('contextSelectionExport.Failed root', failure) }}
        </li>
    </ul>

    <div v-if="hasPreview" class="part-selectionExport-preview">
        <div>
            <h5>{{ $t('contextSelectionExport.Current scope') }}</h5>
            <p>{{ scopeDescription }}</p>
        </div>

        <div class="part-selectionExport-countGrid">
            <div
                v-for="name in countNames"
                :key="name"
                class="part-selectionExport-countCard">
                <span>{{ $t(`contextSelectionExport.counts.${name}`) }}</span>
                <strong>{{ selection.counts[name] }}</strong>
            </div>
        </div>

        <div
            v-if="scopeIncomplete"
            class="part-selectionExport-notice part-selectionExport-scopeWarning">
            <strong>
                {{ $t('contextSelectionExport.Scope warning title') }}
            </strong>
            <p>{{ $t('contextSelectionExport.Scope warning') }}</p>
        </div>

        <div
            v-if="coverageIncomplete"
            class="part-selectionExport-notice part-selectionExport-coverage">
            <strong>{{ $t('contextRelationships.Coverage title') }}</strong>
            <p>{{ $t('contextSelectionExport.Coverage warning') }}</p>
        </div>

        <div class="part-selectionExport-actions">
            <button
                type="button"
                class="part-selectionExport-primary"
                :disabled="state === 'packaging'"
                @click="createArchive">
                {{ $t('contextSelectionExport.Generate') }}
            </button>
            <button
                type="button"
                :disabled="state === 'packaging'"
                @click="resetPreview">
                {{ $t('contextSelectionExport.Clear') }}
            </button>
        </div>
    </div>

    <div v-if="state === 'packaging'" class="part-selectionExport-progress">
        <progress :value="packagingPercent" max="100"></progress>
        <p>{{ $t('contextSelectionExport.Packaging', {
            percent: packagingPercent,
        }) }}</p>
    </div>

    <div v-if="downloadUrl" class="part-selectionExport-download">
        <a
            class="button-upload"
            :href="downloadUrl"
            :download="downloadFileName">
            {{ $t('contextSelectionExport.Download') }}
        </a>
        <span>{{ downloadFileName }}</span>
    </div>
</section>
</template>
