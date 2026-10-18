<script>
import axios from 'axios';
import PageHeader from '@/components/PageHeader.vue';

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
    components: { PageHeader },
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
            runGeneration: 0,
            disposed: false,
            cancelledPackaging: false,
            downloadUrl: '',
            downloadFileName: '',
        };
    },
    computed: {
        copy() {
            return this.$i18n.locale.startsWith('zh') ? {
                scope: '只读导出，仅在点击“开始导出”后读取数据，不会修改数据库。',
                originals: '原始上传文件不在此 ZIP 中；如详情页提供原文件下载，可在那里单独下载。',
                retry: '重新导出',
                incomplete: '数据不完整，可下载',
                downloadIncomplete: '下载不完整的 ZIP',
                packaging: '取消后将丢弃打包结果；已开始的 ZIP 压缩可能仍会在后台完成。',
                discarded: '已取消下载。后台压缩可能仍在完成，其结果将被丢弃。',
            } : {
                scope: 'Read-only export. Data is collected only after you select Start export; the database is not changed.',
                originals: 'Uploaded originals are excluded from this ZIP. Download them separately from detail pages where available.',
                retry: 'Export again',
                incomplete: 'Incomplete data, available to download',
                downloadIncomplete: 'Download incomplete ZIP',
                packaging: 'Cancelling discards the result. ZIP compression already in progress may continue in the background.',
                discarded: 'Download cancelled. Background compression may still finish; its result will be discarded.',
            };
        },
        startLabel() {
            return ['failed', 'cancelled', 'ready', 'ready-incomplete'].includes(this.state)
                ? this.copy.retry : this.$t('dataExport.Start');
        },
        downloadLabel() {
            return this.state === 'ready-incomplete' ? this.copy.downloadIncomplete : this.$t('dataExport.Download');
        },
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
            if (this.state === 'ready-incomplete') return this.copy.incomplete;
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
    },
    beforeUnmount() {
        this.disposed = true;
        this.invalidateRun();
        this.clearDownload();
    },
    methods: {
        invalidateRun() {
            // JSZip cannot be aborted: invalidate every callback before aborting collection.
            this.runGeneration++;
            this.controller?.abort();
            this.controller = null;
        },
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
            this.cancelledPackaging = false;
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
            if (this.isRunning || this.disposed)
                return;
            const generation = ++this.runGeneration;
            this.resetRun();
            this.state = 'collecting';
            const controller = new AbortController();
            this.controller = controller;
            const isCurrent = () => !this.disposed && generation === this.runGeneration;

            try {
                const snapshot = await collectGpcsExport({
                    client: axios,
                    signal: controller.signal,
                    onProgress: progress => {
                        if (isCurrent() && this.state === 'collecting') this.updateCollectionProgress(progress);
                    },
                });
                if (!isCurrent()) return;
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
                        if (!isCurrent() || this.state !== 'packaging') return;
                        this.progress = {
                            stage: 'packaging',
                            completed: percent,
                            total: 100,
                            message: '',
                        };
                    },
                });
                if (!isCurrent()) return;

                this.result = archive;
                this.setFinalCounts(archive.manifest);
                this.downloadUrl = URL.createObjectURL(archive.data);
                this.downloadFileName = archive.fileName;
                this.state = archive.manifest.status === 'COMPLETE'
                    ? 'ready'
                    : 'ready-incomplete';
            } catch (error) {
                if (!isCurrent()) return;
                if (error?.name === 'AbortError') {
                    this.state = 'cancelled';
                    this.errorMessage = '';
                } else {
                    console.error('Frontend data export failed:', error);
                    this.state = 'failed';
                    this.errorMessage = error?.message || String(error);
                }
            } finally {
                if (isCurrent()) this.controller = null;
            }
        },
        cancelExport() {
            if (!this.isRunning) return;
            this.cancelledPackaging = this.state === 'packaging';
            this.invalidateRun();
            this.clearDownload();
            this.state = 'cancelled';
            this.errorMessage = '';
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
    <PageHeader :title="$t('dataExport.Title')" :eyebrow="$t('navigation.Data export')" :description="$t('dataExport.Summary')" />

    <section class="export-panel">
        <h2>{{ $t('dataExport.Scope title') }}</h2>
        <p>{{ copy.scope }}</p>
        <ul class="export-limitations">
            <li>{{ copy.originals }}</li>
            <li>{{ $t('dataExport.Limitation plasmid reconstruction') }}</li>
            <li>{{ $t('dataExport.Limitation page lifetime') }}</li>
        </ul>
        <div class="export-actions">
            <button type="button" class="export-primaryButton" :disabled="isRunning" @click="startExport">
                {{ startLabel }}
            </button>
            <button v-if="isRunning" type="button" @click="cancelExport">
                {{ $t('dataExport.Cancel') }}
            </button>
        </div>
    </section>

    <p class="export-liveStatus" role="status" aria-live="polite" aria-atomic="true">{{ stateLabel }}</p>
    <section v-if="showProgress" class="export-panel" aria-labelledby="export-status-title">
        <div class="export-statusHeader">
            <div>
                <p class="export-statusLabel">{{ $t('dataExport.Status') }}</p>
                <h2 id="export-status-title">{{ stateLabel }}</h2>
            </div>
        </div>

        <div v-if="isRunning" class="export-progressBlock">
            <label for="export-progress">{{ progressLabel }}</label>
            <progress id="export-progress" :value="progressValue" :max="progressMax"></progress>
            <p v-if="state === 'packaging'">{{ copy.packaging }}</p>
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

        <div v-if="state === 'ready'" class="export-notice">
            {{ $t('dataExport.Complete message') }}
        </div>
        <div v-else-if="state === 'ready-incomplete'" class="export-notice">
            {{ $t('dataExport.Incomplete message') }}
        </div>
        <div v-else-if="state === 'cancelled'" class="export-notice">
            {{ cancelledPackaging ? copy.discarded : $t('dataExport.Cancelled message') }}
        </div>
        <div v-else-if="state === 'failed'" class="export-notice" role="alert">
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
            <a class="export-primaryButton" :href="downloadUrl" :download="downloadFileName">
                {{ downloadLabel }}
            </a>
            <span>{{ downloadFileName }}</span>
        </div>
    </section>
</div>
</template>
