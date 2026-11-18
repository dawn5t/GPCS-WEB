<script>
import axios from 'axios';
import { selectionExportLifecycle } from '@/utils/selectionExportLifecycle.js';

import '@/assets/PartSelectionExport.css';
import {
    buildExperimentExportSelection,
} from '@/utils/gpcsExperimentExportSelection.js';
import {
    resolveExperimentSelectionData,
} from '@/utils/gpcsExperimentSelectionData.js';
import {
    buildManifest,
    createExportArchive,
} from '@/utils/gpcsExportFiles.js';

const COUNT_NAMES = Object.freeze([
    'parts',
    'sequences',
    'records',
    'experiments',
    'contexts',
    'methods',
]);

export default {
    props: {
        rootExperimentIDs: {
            type: Array,
            required: true,
        },
    },
    data() {
        return {
            controller: null,
            includeRelatedData: true,
            selection: null,
            rootFailures: [],
            progress: {
                stage: '',
                completed: 0,
                total: 1,
            },
            operationGeneration: 0,
            state: 'idle',
            errorMessage: '',
            packagingPercent: 0,
            downloadUrl: '',
            downloadFileName: '',
        };
    },
    computed: {
        rootSignature() {
            return [...new Set(this.rootExperimentIDs.map(String))]
                .sort()
                .join('|');
        },
        isPreparing() {
            return this.state === 'resolving';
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
            return buildManifest(this.selection.snapshot, {
                scope: this.selection.scope,
            });
        },
        scopeIncomplete() {
            return this.previewManifest?.scope?.dataStatus === 'INCOMPLETE';
        },
        scopeDescription() {
            return this.includeRelatedData
                ? this.$t('experimentSelectionExport.Related mode')
                : this.$t('experimentSelectionExport.Root only mode');
        },
        progressMax() {
            return this.progress.total > 0 ? this.progress.total : 1;
        },
        progressValue() {
            return Math.min(this.progress.completed, this.progressMax);
        },
        progressLabel() {
            const stageKey = `dataExport.stages.${this.progress.stage}`;
            const stage = this.$te(stageKey)
                ? this.$t(stageKey)
                : this.$t('experimentSelectionExport.Resolving');
            if (this.progress.total > 0) {
                return `${stage} ${this.progress.completed}/` +
                    `${this.progress.total}`;
            }
            return stage;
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
    beforeUnmount() {
        this.clearPreview();
    },
    methods: {
        ...selectionExportLifecycle(createExportArchive, URL),
        clearPreview() {
            this.operationGeneration++;
            this.controller?.abort();
            this.controller = null;
            this.clearDownload();
            this.selection = null;
            this.rootFailures = [];
            this.errorMessage = '';
            this.packagingPercent = 0;
            this.progress = {
                stage: '',
                completed: 0,
                total: 1,
            };
            this.state = 'idle';
        },
        async preparePreview() {
            if (this.rootExperimentIDs.length === 0)
                return;
            this.clearPreview();
            const generation = this.operationGeneration;
            const rootIDs = [...this.rootExperimentIDs];
            const includeRelatedData = this.includeRelatedData;
            this.state = 'resolving';
            this.controller = new AbortController();
            const startedAt = new Date().toISOString();
            try {
                const selectionData = await resolveExperimentSelectionData({
                    rootExperimentIDs: rootIDs,
                    includeRelatedData,
                    client: axios,
                    signal: this.controller.signal,
                    onProgress: progress => {
                        if (generation === this.operationGeneration) this.progress = progress;
                    },
                });
                if (generation !== this.operationGeneration) return;
                this.rootFailures = selectionData.failures.experiments;
                if (this.rootFailures.length > 0) {
                    throw new Error(
                        this.$t('experimentSelectionExport.Root failure'),
                    );
                }
                this.selection = buildExperimentExportSelection({
                    selectionData,
                    includeRelatedData,
                    source: globalThis.location?.origin ?? '',
                    startedAt,
                    finishedAt: new Date().toISOString(),
                });
                this.state = 'preview';
            } catch (error) {
                if (generation !== this.operationGeneration) return;
                if (
                    error?.name === 'AbortError' ||
                    error?.code === 'ERR_CANCELED'
                ) {
                    this.state = 'idle';
                    return;
                }
                this.state = 'failed';
                this.errorMessage = error?.message ?? String(error);
            } finally {
                if (generation === this.operationGeneration) this.controller = null;
            }
        },
        resetPreview() {
            this.clearPreview();
        },
    },
};
</script>

<template>
<section class="part-selectionExport experiment-selectionExport"
    aria-live="polite">
    <div class="part-selectionExport-header">
        <div>
            <h4>{{ $t('experimentSelectionExport.Title') }}</h4>
            <p>{{ $t('experimentSelectionExport.Selected roots', {
                count: rootExperimentIDs.length,
            }) }}</p>
        </div>
        <button
            v-if="state === 'idle' || (state === 'failed' && !hasPreview)"
            type="button"
            class="part-selectionExport-primary"
            :disabled="rootExperimentIDs.length === 0"
            @click="preparePreview">
            {{ $t('experimentSelectionExport.Preview') }}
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
                    {{ $t('experimentSelectionExport.Include related') }}
                </strong>
                <small>
                    {{ $t('experimentSelectionExport.Related explanation') }}
                </small>
            </span>
        </label>
    </div>

    <div v-if="isPreparing" class="part-selectionExport-progress">
        <progress :value="progressValue" :max="progressMax"></progress>
        <p>{{ progressLabel }}</p>
        <button type="button" @click="cancelPreparation">
            {{ $t('experimentSelectionExport.Cancel') }}
        </button>
    </div>

    <div v-if="state === 'failed'"
        class="part-selectionExport-notice part-selectionExport-error">
        {{ $t('experimentSelectionExport.Failed', {
            message: errorMessage,
        }) }}
    </div>

    <ul v-if="rootFailures.length > 0" class="part-selectionExport-failures">
        <li v-for="failure in rootFailures" :key="failure.ID">
            {{ $t('experimentSelectionExport.Failed root', failure) }}
        </li>
    </ul>

    <div v-if="hasPreview" class="part-selectionExport-preview">
        <div>
            <h5>{{ $t('experimentSelectionExport.Current scope') }}</h5>
            <p>{{ scopeDescription }}</p>
        </div>

        <div class="part-selectionExport-countGrid">
            <div v-for="name in countNames" :key="name"
                class="part-selectionExport-countCard">
                <span>
                    {{ $t(`experimentSelectionExport.counts.${name}`) }}
                </span>
                <strong>{{ selection.counts[name] }}</strong>
            </div>
        </div>

        <div v-if="scopeIncomplete"
            class="part-selectionExport-notice
                part-selectionExport-scopeWarning">
            <strong>
                {{ $t('experimentSelectionExport.Scope warning title') }}
            </strong>
            <p>{{ $t('experimentSelectionExport.Scope warning') }}</p>
        </div>

        <div class="part-selectionExport-actions">
            <button
                type="button"
                class="part-selectionExport-primary"
                :disabled="state === 'packaging'"
                @click="createArchive">
                {{ $t('experimentSelectionExport.Generate') }}
            </button>
            <button
                type="button"
                :disabled="state === 'packaging'"
                @click="resetPreview">
                {{ $t('experimentSelectionExport.Clear') }}
            </button>
        </div>
    </div>

    <div v-if="state === 'packaging'" class="part-selectionExport-progress">
        <progress :value="packagingPercent" max="100"></progress>
        <p>{{ $t('experimentSelectionExport.Packaging', {
            percent: packagingPercent,
        }) }}</p>
    </div>

    <div v-if="downloadUrl" class="part-selectionExport-download">
        <a
            class="button-upload"
            :href="downloadUrl"
            :download="downloadFileName">
            {{ $t('experimentSelectionExport.Download') }}
        </a>
        <span>{{ downloadFileName }}</span>
    </div>
</section>
</template>
