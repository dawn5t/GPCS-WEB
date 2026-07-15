<script>
import axios from 'axios';

import '@/assets/DataExport.css';
import { collectGpcsExport } from '@/utils/gpcsDataExport.js';
import { createExportArchive } from '@/utils/gpcsExportFiles.js';

const EMPTY_COUNTS = Object.freeze({
    experiments: 0,
    records: 0,
    contexts: 0,
    methods: 0,
    parts: 0,
});

export default {
    data() {
        return {
            state: 'idle',
            progress: {
                stage: '',
                completed: 0,
                total: 0,
                message: '',
            },
            counts: { ...EMPTY_COUNTS },
            result: null,
            errorMessage: '',
            controller: null,
            downloadUrl: '',
            downloadFileName: '',
        };
    },
    computed: {
        isRunning() {
            return this.state === 'collecting' || this.state === 'packaging';
        },
        showProgress() {
            return this.state !== 'idle';
        },
        progressMax() {
            return this.progress.total > 0 ? this.progress.total : 1;
        },
        progressValue() {
            return Math.min(this.progress.completed, this.progressMax);
        },
        stateLabel() {
            return this.$t(`dataExport.states.${this.state}`);
        },
        progressLabel() {
            if (this.state === 'packaging')
                return this.$t('dataExport.Packaging progress', {
                    percent: Math.round(this.progressValue),
                });
            if (!this.progress.stage)
                return this.stateLabel;
            const stageKey = `dataExport.stages.${this.progress.stage}`;
            const stage = this.$te(stageKey) ? this.$t(stageKey) : this.progress.stage;
            if (this.progress.total > 0) {
                return this.$t('dataExport.Collection progress', {
                    stage,
                    completed: this.progress.completed,
                    total: this.progress.total,
                });
            }
            return stage;
        },
        failureGroups() {
            if (!this.result?.manifest?.failures)
                return [];
            return Object.entries(this.result.manifest.failures)
                .filter(([, failures]) => failures.length > 0)
                .map(([name, failures]) => ({ name, failures }));
        },
        statusClass() {
            if (this.state === 'ready')
                return 'export-status-success';
            if (this.state === 'ready-incomplete')
                return 'export-status-warning';
            if (this.state === 'failed')
                return 'export-status-error';
            return 'export-status-info';
        },
    },
    beforeUnmount() {
        if (this.isRunning)
            this.controller?.abort();
        this.clearDownload();
    },
    methods: {
        clearDownload() {
            if (this.downloadUrl)
                URL.revokeObjectURL(this.downloadUrl);
            this.downloadUrl = '';
            this.downloadFileName = '';
        },
        resetRun() {
            this.clearDownload();
            this.result = null;
            this.errorMessage = '';
            this.counts = { ...EMPTY_COUNTS };
            this.progress = {
                stage: '',
                completed: 0,
                total: 0,
                message: '',
            };
        },
        updateCollectionProgress(progress) {
            this.progress = {
                stage: progress.stage,
                completed: progress.completed,
                total: progress.total,
                message: progress.message,
            };
            this.counts = {
                ...this.counts,
                ...(progress.counts ?? {}),
            };
        },
        setFinalCounts(manifest) {
            this.counts = {
                experiments: manifest.counts.exportedExperiments,
                records: manifest.counts.records,
                contexts: manifest.counts.exportedContexts,
                methods: manifest.counts.exportedMethods,
                parts: manifest.counts.exportedParts,
            };
        },
        async startExport() {
            if (this.isRunning)
                return;
            this.resetRun();
            this.state = 'collecting';
            this.controller = new AbortController();

            try {
                const snapshot = await collectGpcsExport({
                    client: axios,
                    signal: this.controller.signal,
                    onProgress: progress => this.updateCollectionProgress(progress),
                });
                this.counts = {
                    experiments: snapshot.experiments.length,
                    records: snapshot.records.length,
                    contexts: snapshot.contexts.length,
                    methods: snapshot.methods.length,
                    parts: snapshot.parts.length,
                };
                this.state = 'packaging';
                this.progress = {
                    stage: 'packaging',
                    completed: 0,
                    total: 100,
                    message: '',
                };
                const archive = await createExportArchive(snapshot, {
                    onProgress: percent => {
                        this.progress = {
                            stage: 'packaging',
                            completed: percent,
                            total: 100,
                            message: '',
                        };
                    },
                });
                if (this.controller.signal.aborted)
                    throw Object.assign(new Error('Export cancelled'), { name: 'AbortError' });

                this.result = archive;
                this.setFinalCounts(archive.manifest);
                this.downloadUrl = URL.createObjectURL(archive.data);
                this.downloadFileName = archive.fileName;
                this.state = archive.manifest.status === 'COMPLETE'
                    ? 'ready'
                    : 'ready-incomplete';
            } catch (error) {
                if (error?.name === 'AbortError') {
                    this.state = 'cancelled';
                    this.errorMessage = '';
                } else {
                    console.error('Frontend data export failed:', error);
                    this.state = 'failed';
                    this.errorMessage = error?.message || String(error);
                }
            } finally {
                this.controller = null;
            }
        },
        cancelExport() {
            this.controller?.abort();
        },
        failureLabel(name) {
            const key = `dataExport.failureGroups.${name}`;
            return this.$te(key) ? this.$t(key) : name;
        },
    },
};
</script>

<template>
<div class="export-page">
    <section class="export-hero">
        <p class="export-eyebrow">{{ $t('navigation.Data export') }}</p>
        <h2>{{ $t('dataExport.Title') }}</h2>
        <p class="export-summary">{{ $t('dataExport.Summary') }}</p>
    </section>

    <section class="export-panel">
        <h3>{{ $t('dataExport.Scope title') }}</h3>
        <p>{{ $t('dataExport.Scope description') }}</p>
        <ul class="export-limitations">
            <li>{{ $t('dataExport.Limitation original files') }}</li>
            <li>{{ $t('dataExport.Limitation plasmid reconstruction') }}</li>
            <li>{{ $t('dataExport.Limitation external references') }}</li>
            <li>{{ $t('dataExport.Limitation page lifetime') }}</li>
        </ul>
        <div class="export-actions">
            <button class="export-primaryButton" :disabled="isRunning" @click="startExport">
                {{ $t('dataExport.Start') }}
            </button>
            <button v-if="isRunning" @click="cancelExport">
                {{ $t('dataExport.Cancel') }}
            </button>
        </div>
    </section>

    <section v-if="showProgress" class="export-panel" aria-live="polite">
        <div class="export-statusHeader">
            <div>
                <p class="export-statusLabel">{{ $t('dataExport.Status') }}</p>
                <h3>{{ stateLabel }}</h3>
            </div>
            <span class="export-statusBadge" :class="statusClass">
                {{ stateLabel }}
            </span>
        </div>

        <div v-if="isRunning" class="export-progressBlock">
            <progress :value="progressValue" :max="progressMax"></progress>
            <p>{{ progressLabel }}</p>
        </div>

        <div class="export-countGrid">
            <div class="export-countCard">
                <span>{{ $t('dataExport.counts.Experiments') }}</span>
                <strong>{{ counts.experiments }}</strong>
            </div>
            <div class="export-countCard">
                <span>{{ $t('dataExport.counts.Records') }}</span>
                <strong>{{ counts.records }}</strong>
            </div>
            <div class="export-countCard">
                <span>{{ $t('dataExport.counts.Contexts') }}</span>
                <strong>{{ counts.contexts }}</strong>
            </div>
            <div class="export-countCard">
                <span>{{ $t('dataExport.counts.Methods') }}</span>
                <strong>{{ counts.methods }}</strong>
            </div>
            <div class="export-countCard">
                <span>{{ $t('dataExport.counts.Parts') }}</span>
                <strong>{{ counts.parts }}</strong>
            </div>
        </div>

        <div v-if="state === 'ready'" class="export-notice export-notice-success">
            {{ $t('dataExport.Complete message') }}
        </div>
        <div v-else-if="state === 'ready-incomplete'" class="export-notice export-notice-warning">
            {{ $t('dataExport.Incomplete message') }}
        </div>
        <div v-else-if="state === 'cancelled'" class="export-notice">
            {{ $t('dataExport.Cancelled message') }}
        </div>
        <div v-else-if="state === 'failed'" class="export-notice export-notice-error">
            {{ $t('dataExport.Failed message', { message: errorMessage }) }}
        </div>

        <div v-if="failureGroups.length > 0" class="export-failures">
            <h3>{{ $t('dataExport.Failure summary') }}</h3>
            <div v-for="group in failureGroups" :key="group.name" class="export-failureGroup">
                <h4>{{ failureLabel(group.name) }} ({{ group.failures.length }})</h4>
                <ul>
                    <li v-for="(failure, index) in group.failures" :key="`${group.name}-${failure.ID ?? index}`">
                        <span v-if="failure.ID !== undefined">ID {{ failure.ID }}: </span>{{ failure.error }}
                    </li>
                </ul>
            </div>
        </div>

        <div v-if="downloadUrl" class="export-downloadRow">
            <a class="button-upload" :href="downloadUrl" :download="downloadFileName">
                {{ $t('dataExport.Download') }}
            </a>
            <span>{{ downloadFileName }}</span>
        </div>
    </section>
</div>
</template>
