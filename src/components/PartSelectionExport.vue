<script>
import axios from 'axios';

import '@/assets/PartSelectionExport.css';
import {
    buildManifest,
    createExportArchive,
} from '@/utils/gpcsExportFiles.js';
import {
    buildPartExportSelection,
    diffPartExportCounts,
} from '@/utils/gpcsPartExportSelection.js';
import { resolvePartSelectionRoots } from '@/utils/gpcsPartSelectionRoots.js';
import { gpcsRelationshipSession } from '@/utils/gpcsRelationshipSession.js';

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
            'Part selection export prepared without a relationship scan',
        ],
    };
}

export default {
    props: {
        rootPartIDs: {
            type: Array,
            required: true,
        },
        rootParts: {
            type: Array,
            default: () => [],
        },
    },
    data() {
        return {
            sessionState: gpcsRelationshipSession.getState(),
            unsubscribe: null,
            rootController: null,
            operationGeneration: 0,
            includeRelatedData: true,
            includeContextExpanded: false,
            rootOnlySelection: null,
            directSelection: null,
            expandedSelection: null,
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
            return [...new Set(this.rootPartIDs.map(String))]
                .sort()
                .join('|');
        },
        isPreparing() {
            return this.state === 'scanning' || this.state === 'resolving';
        },
        hasPreview() {
            if (!this.includeRelatedData)
                return Boolean(this.rootOnlySelection);
            return Boolean(this.directSelection && this.expandedSelection);
        },
        activeSelection() {
            if (!this.hasPreview)
                return null;
            if (!this.includeRelatedData)
                return this.rootOnlySelection;
            return this.includeContextExpanded
                ? this.expandedSelection
                : this.directSelection;
        },
        countNames() {
            return COUNT_NAMES;
        },
        expandedAdditions() {
            return diffPartExportCounts(
                this.directSelection?.counts,
                this.expandedSelection?.counts,
            );
        },
        previewManifest() {
            if (!this.activeSelection)
                return null;
            if (this.includeRelatedData && !this.sessionState.result)
                return null;
            return buildManifest(this.activeSelection.snapshot, {
                scope: this.activeSelection.scope,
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
            if (!this.includeRelatedData)
                return this.$t('partSelectionExport.Root only mode');
            if (this.includeContextExpanded)
                return this.$t('partSelectionExport.Expanded mode');
            return this.$t('partSelectionExport.Direct mode');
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
                return this.$t('partSelectionExport.Resolving roots');
            const progress = this.sessionState.progress;
            const stageKey = `dataExport.stages.${progress.stage}`;
            const stage = this.$te(stageKey)
                ? this.$t(stageKey)
                : progress.stage;
            if (progress.total > 0)
                return `${stage} ${progress.completed}/${progress.total}`;
            return stage || this.$t('partSelectionExport.Preparing scan');
        },
    },
    watch: {
        rootSignature() {
            this.clearPreview();
        },
        includeRelatedData(value) {
            if (!value)
                this.includeContextExpanded = false;
            this.clearPreview();
        },
        includeContextExpanded() {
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
        this.clearPreview();
    },
    methods: {
        clearDownload() {
            if (this.downloadUrl)
                URL.revokeObjectURL(this.downloadUrl);
            this.downloadUrl = '';
            this.downloadFileName = '';
        },
        clearPreview() {
            this.operationGeneration++;
            if (this.state === 'scanning')
                gpcsRelationshipSession.cancel();
            this.rootController?.abort();
            this.rootController = null;
            this.clearDownload();
            this.rootOnlySelection = null;
            this.directSelection = null;
            this.expandedSelection = null;
            this.rootFailures = [];
            this.errorMessage = '';
            this.packagingPercent = 0;
            this.state = 'idle';
        },
        cancelPreparation() {
            if (!this.isPreparing)
                return;
            this.operationGeneration++;
            if (this.state === 'scanning')
                gpcsRelationshipSession.cancel();
            this.rootController?.abort();
            this.rootController = null;
            this.state = 'idle';
        },
        async preparePreview() {
            if (this.rootPartIDs.length === 0)
                return;
            this.clearPreview();
            const generation = this.operationGeneration;
            try {
                const startedAt = new Date().toISOString();
                let sessionResult = null;
                if (this.includeRelatedData) {
                    this.state = 'scanning';
                    sessionResult = await gpcsRelationshipSession.load({
                        client: axios,
                    });
                    if (generation !== this.operationGeneration)
                        return;
                }

                this.state = 'resolving';
                this.rootController = new AbortController();
                const roots = await resolvePartSelectionRoots({
                    snapshot: sessionResult?.snapshot,
                    rootPartIDs: this.rootPartIDs,
                    suppliedParts: this.rootParts,
                    client: axios,
                    signal: this.rootController.signal,
                });
                if (generation !== this.operationGeneration)
                    return;
                this.rootFailures = roots.failures;
                if (roots.failures.length > 0)
                    throw new Error(this.$t('partSelectionExport.Root failure'));

                if (!this.includeRelatedData) {
                    this.rootOnlySelection = buildPartExportSelection({
                        snapshot: createRootOnlySnapshot(startedAt),
                        rootPartIDs: this.rootPartIDs,
                        rootParts: roots.parts,
                        includeRelatedData: false,
                    });
                    this.state = 'preview';
                    return;
                }

                this.directSelection = buildPartExportSelection({
                    snapshot: sessionResult.snapshot,
                    index: sessionResult.index,
                    rootPartIDs: this.rootPartIDs,
                    rootParts: roots.parts,
                    includeContextExpanded: false,
                });
                this.expandedSelection = buildPartExportSelection({
                    snapshot: sessionResult.snapshot,
                    index: sessionResult.index,
                    rootPartIDs: this.rootPartIDs,
                    rootParts: roots.parts,
                    includeContextExpanded: true,
                });
                this.state = 'preview';
            } catch (error) {
                if (generation !== this.operationGeneration)
                    return;
                if (error?.name === 'AbortError') {
                    this.state = 'idle';
                    return;
                }
                this.state = 'failed';
                this.errorMessage = error?.message ?? String(error);
            } finally {
                if (generation === this.operationGeneration)
                    this.rootController = null;
            }
        },
        async createArchive() {
            if (!this.activeSelection)
                return;
            if (this.includeRelatedData && !this.sessionState.result)
                return;
            const generation = ++this.operationGeneration;
            this.clearDownload();
            this.errorMessage = '';
            this.state = 'packaging';
            this.packagingPercent = 0;
            try {
                const result = await createExportArchive(
                    this.activeSelection.snapshot,
                    {
                        scope: this.activeSelection.scope,
                        relationshipCoverage: this.includeRelatedData
                            ? this.sessionState.result.manifest
                            : null,
                        onProgress: percent => {
                            if (generation === this.operationGeneration)
                                this.packagingPercent = Math.round(percent);
                        },
                    },
                );
                if (generation !== this.operationGeneration)
                    return;
                this.downloadUrl = URL.createObjectURL(result.data);
                this.downloadFileName = result.fileName;
                this.state = 'ready';
            } catch (error) {
                if (generation !== this.operationGeneration)
                    return;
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
<section class="part-selectionExport" aria-live="polite">
    <div class="part-selectionExport-header">
        <div>
            <h4>{{ $t('partSelectionExport.Title') }}</h4>
            <p>{{ $t('partSelectionExport.Selected roots', {
                count: rootPartIDs.length,
            }) }}</p>
        </div>
        <button
            v-if="state === 'idle' || (state === 'failed' && !hasPreview)"
            type="button"
            class="part-selectionExport-primary"
            :disabled="rootPartIDs.length === 0"
            @click="preparePreview">
            {{ $t('partSelectionExport.Preview') }}
        </button>
    </div>

    <div class="part-selectionExport-options">
        <label class="part-selectionExport-option">
            <input
                v-model="includeRelatedData"
                type="checkbox"
                :disabled="isPreparing || state === 'packaging'" />
            <span>
                <strong>{{ $t('partSelectionExport.Include related') }}</strong>
                <small>{{ $t('partSelectionExport.Related explanation') }}</small>
            </span>
        </label>

        <label
            class="part-selectionExport-option part-selectionExport-option-nested"
            :class="{ 'part-selectionExport-option-disabled': !includeRelatedData }">
            <input
                v-model="includeContextExpanded"
                type="checkbox"
                :disabled="!includeRelatedData || isPreparing || state === 'packaging'" />
            <span>
                <strong>{{ $t('partSelectionExport.Include expanded') }}</strong>
                <small>{{ $t('partSelectionExport.Expanded explanation') }}</small>
            </span>
        </label>
    </div>

    <div v-if="isPreparing" class="part-selectionExport-progress">
        <progress :value="progressValue" :max="progressMax"></progress>
        <p>{{ progressLabel }}</p>
        <button type="button" @click="cancelPreparation">
            {{ $t('partSelectionExport.Cancel') }}
        </button>
    </div>

    <div
        v-if="state === 'failed'"
        class="part-selectionExport-notice part-selectionExport-error">
        {{ $t('partSelectionExport.Failed', { message: errorMessage }) }}
    </div>

    <ul v-if="rootFailures.length > 0" class="part-selectionExport-failures">
        <li v-for="failure in rootFailures" :key="failure.ID">
            {{ $t('partSelectionExport.Failed root', failure) }}
        </li>
    </ul>

    <div v-if="hasPreview" class="part-selectionExport-preview">
        <div>
            <h5>{{ $t('partSelectionExport.Current scope') }}</h5>
            <p>{{ scopeDescription }}</p>
        </div>

        <div class="part-selectionExport-countGrid">
            <div
                v-for="name in countNames"
                :key="name"
                class="part-selectionExport-countCard">
                <span>{{ $t(`partSelectionExport.counts.${name}`) }}</span>
                <strong>{{ activeSelection.counts[name] }}</strong>
            </div>
        </div>

        <p v-if="includeRelatedData" class="part-selectionExport-additions">
            {{ $t('partSelectionExport.Expanded additions', expandedAdditions) }}
        </p>

        <div
            v-if="scopeIncomplete"
            class="part-selectionExport-notice part-selectionExport-scopeWarning">
            <strong>{{ $t('partSelectionExport.Scope warning title') }}</strong>
            <p>{{ $t('partSelectionExport.Scope warning') }}</p>
        </div>

        <div
            v-if="coverageIncomplete"
            class="part-selectionExport-notice part-selectionExport-coverage">
            <strong>{{ $t('partRelationships.Coverage title') }}</strong>
            <p>{{ $t('partSelectionExport.Coverage warning') }}</p>
        </div>

        <div class="part-selectionExport-actions">
            <button
                type="button"
                class="part-selectionExport-primary"
                :disabled="state === 'packaging'"
                @click="createArchive">
                {{ $t('partSelectionExport.Generate') }}
            </button>
            <button
                type="button"
                :disabled="state === 'packaging'"
                @click="resetPreview">
                {{ $t('partSelectionExport.Clear') }}
            </button>
        </div>
    </div>

    <div v-if="state === 'packaging'" class="part-selectionExport-progress">
        <progress :value="packagingPercent" max="100"></progress>
        <p>{{ $t('partSelectionExport.Packaging', {
            percent: packagingPercent,
        }) }}</p>
    </div>

    <div v-if="downloadUrl" class="part-selectionExport-download">
        <a
            class="button-upload"
            :href="downloadUrl"
            :download="downloadFileName">
            {{ $t('partSelectionExport.Download') }}
        </a>
        <span>{{ downloadFileName }}</span>
    </div>
</section>
</template>
