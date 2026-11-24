<script>
import axios from 'axios';
import { markRaw } from 'vue';
import { catalogDataContext } from '@/auth.js';
import { selectionExportLifecycle } from '@/utils/selectionExportLifecycle.js';
import { buildManifest, createExportArchive } from '@/utils/gpcsExportFiles.js';
import { buildPartExportSelection } from '@/utils/gpcsPartExportSelection.js';
import { resolvePartSelectionRoots } from '@/utils/gpcsPartSelectionRoots.js';
import { prepareTargetedPartExport, validateTargetedPartExport } from '@/utils/gpcsTargetedPartExport.js';

import '@/assets/PartSelectionExport.css';

const COUNT_NAMES = ['parts', 'sequences', 'records', 'experiments', 'contexts', 'methods'];

function createRootOnlySnapshot(startedAt) {
    return {
        source: globalThis.location?.origin ?? '',
        startedAt,
        finishedAt: new Date().toISOString(),
        settings: { relationshipScan: false },
        pagination: {},
        failures: {
            experimentList: [], experiments: [], contextList: [], contexts: [],
            recordContexts: [], methods: [], parts: [], sequences: [],
        },
        logs: ['Root Part selection prepared'],
    };
}

export default {
    props: {
        rootPartIDs: { type: Array, required: true },
        rootParts: { type: Array, default: () => [] },
    },
    data() {
        return {
            rootController: null,
            operationGeneration: 0,
            includeRelatedData: true,
            includeContextExpanded: false,
            selection: null,
            cachedSelection: null,
            rootFailures: [],
            state: 'idle',
            errorMessage: '',
            batchProgress: null,
            packagingPercent: 0,
            downloadUrl: '',
            downloadFileName: '',
        };
    },
    computed: {
        rootSignature() {
            return [...new Set(this.rootPartIDs.map(String))].sort().join('|');
        },
        dataContext() {
            return catalogDataContext.value;
        },
        relationMode() {
            if (!this.includeRelatedData)
                return 'none';
            return this.includeContextExpanded ? 'context-expanded' : 'direct';
        },
        isPreparing() {
            return ['preparing', 'resolving', 'checking'].includes(this.state);
        },
        hasPreview() {
            return Boolean(this.selection);
        },
        activeSelection() {
            return this.selection;
        },
        countNames() {
            return COUNT_NAMES;
        },
        expandedAdditions() {
            return this.selection?.expandedAdditions;
        },
        previewManifest() {
            return this.selection?.manifest ?? null;
        },
        scopeIncomplete() {
            return this.previewManifest?.scope?.dataStatus === 'INCOMPLETE';
        },
        coverageIncomplete() {
            return this.previewManifest?.relationshipCoverage?.status === 'INCOMPLETE';
        },
        previewIssues() {
            const manifest = this.previewManifest;
            const failures = Object.entries(manifest?.failures ?? {}).flatMap(([group, issues]) =>
                issues.map(issue => ({...issue, group: group === 'recordContexts' ? 'contexts' : group})));
            const coverage = (manifest?.relationshipCoverage?.issues ?? []).map(issue => ({
                ...issue, error: issue.code, group: issue.entityType === 'scope' ? 'scope' : issue.entityType + 's',
            }));
            const seen = new Set();
            const perGroup = new Map();
            const details = [];
            for (const issue of [...coverage, ...failures]) {
                const count = perGroup.get(issue.group) ?? 0;
                const key = JSON.stringify([issue.group, issue.ID, issue.recordID, issue.sourcePosition]);
                if (count >= 10 || seen.has(key))
                    continue;
                seen.add(key);
                perGroup.set(issue.group, count + 1);
                details.push({...issue, label: issue.group === 'scope'
                    ? this.$t('partSelectionExport.Current scope')
                    : this.$t('partSelectionExport.counts.' + issue.group)});
            }
            return details;
        },
        scopeDescription() {
            const labels = {none: 'Root only mode', direct: 'Direct mode', 'context-expanded': 'Expanded mode'};
            return this.$t('partSelectionExport.' + labels[this.relationMode]);
        },
        progressLabel() {
            if (this.state === 'preparing' && this.batchProgress)
                return this.$t('partSelectionExport.Preparing batches', this.batchProgress);
            const labels = {resolving: 'Resolving roots', preparing: 'Preparing selection', checking: 'Checking version'};
            return this.$t('partSelectionExport.' + labels[this.state]);
        },
    },
    watch: {
        rootSignature() { this.clearPreview(); },
        dataContext() { this.clearPreview(); },
        includeRelatedData(value) {
            if (!value)
                this.includeContextExpanded = false;
            this.clearPreview();
        },
        includeContextExpanded() { this.clearPreview(); },
    },
    beforeUnmount() { this.clearPreview(); },
    deactivated() { this.clearPreview(); },
    methods: {
        ...selectionExportLifecycle(createExportArchive, URL),
        clearPreview(keepCache = false) {
            this.operationGeneration++;
            this.rootController?.abort();
            this.rootController = null;
            this.clearDownload();
            this.selection = null;
            if (!keepCache)
                this.cachedSelection = null;
            this.rootFailures = [];
            this.errorMessage = '';
            this.batchProgress = null;
            this.packagingPercent = 0;
            this.state = 'idle';
        },
        currentOperation(generation, context, signature, mode) {
            return this.operationGeneration === generation && this.dataContext === context
                && this.rootSignature === signature && this.relationMode === mode;
        },
        selectionError(error) {
            const detail = error?.response?.data?.detail;
            const code = detail?.code ?? error?.code;
            const status = error?.response?.status;
            const labels = {
                selection_source_changed: 'Source changed',
                selection_index_unavailable: 'Index unavailable',
                invalid_selection_response: 'Invalid response',
                selection_root_unavailable: 'Root unavailable',
                selection_dataset_unavailable: 'Access changed',
                selection_read_denied: 'Access changed',
                selection_read_budget_exceeded: 'Selection too large',
                selection_too_many_roots: 'Too many roots',
                selection_request_too_large: 'Selection too large',
                selection_response_too_large: 'Selection too large',
                selection_batch_item_too_large: 'Batch item too large',
                selection_batch_total_exceeded: 'Batch total too large',
                invalid_selection_batch: 'Invalid response',
                invalid_selection_request: 'Invalid selection',
            };
            const key = labels[code] ?? (status === 404 || status === 405 ? 'Prepared export unavailable'
                : status === 403 ? 'Access or version' : status === 401 ? 'Access changed' : null);
            return key ? this.$t('partSelectionExport.' + key, {
                ID: detail?.ID ?? error?.ID, limit: detail?.limit,
                entity: error?.entity ? this.$t('partSelectionExport.counts.' + error.entity) : '',
            })
                : error?.message ?? String(error);
        },
        failPreparation(error) {
            const rootFailures = this.rootFailures;
            this.clearPreview();
            if (error?.name === 'AbortError' || error?.code === 'ERR_CANCELED')
                return;
            this.rootFailures = rootFailures;
            this.state = 'failed';
            this.errorMessage = this.selectionError(error);
        },
        async preparePreview() {
            if (this.rootPartIDs.length === 0)
                return;
            this.clearPreview(true);
            const generation = this.operationGeneration;
            const context = this.dataContext;
            const signature = this.rootSignature;
            const mode = this.relationMode;
            const controller = new AbortController();
            this.rootController = controller;
            const current = () => this.currentOperation(generation, context, signature, mode);
            try {
                let selection;
                if (mode === 'none') {
                    this.state = 'resolving';
                    const startedAt = new Date().toISOString();
                    const roots = await resolvePartSelectionRoots({
                        rootPartIDs: this.rootPartIDs,
                        suppliedParts: this.rootParts,
                        client: axios,
                        signal: controller.signal,
                    });
                    if (!current())
                        return;
                    this.rootFailures = roots.failures;
                    if (roots.failures.length > 0)
                        throw new Error(this.$t('partSelectionExport.Root failure'));
                    selection = buildPartExportSelection({
                        snapshot: createRootOnlySnapshot(startedAt),
                        rootPartIDs: this.rootPartIDs,
                        rootParts: roots.parts,
                        includeRelatedData: false,
                    });
                    selection.manifest = buildManifest(selection.snapshot, {scope: selection.scope});
                } else {
                    this.state = 'preparing';
                    const cache = this.cachedSelection;
                    if (cache?.context === context && cache.signature === signature && cache.mode === mode) {
                        await validateTargetedPartExport({
                            client: axios, dataVersion: cache.selection.dataVersion, signal: controller.signal,
                        });
                        selection = cache.selection;
                    } else {
                        selection = await prepareTargetedPartExport({
                            client: axios, rootPartIDs: this.rootPartIDs,
                            relationMode: mode, signal: controller.signal,
                            onProgress: progress => { if (current()) this.batchProgress = progress; },
                        });
                    }
                }
                if (!current())
                    return;
                this.batchProgress = null;
                this.selection = markRaw(selection);
                if (mode !== 'none')
                    this.cachedSelection = {context, signature, mode, selection: this.selection};
                this.state = 'preview';
            } catch (error) {
                if (current())
                    this.failPreparation(error);
            } finally {
                if (this.rootController === controller)
                    this.rootController = null;
            }
        },
        async withValidatedSelection(action) {
            if (!this.selection || this.isPreparing || this.state === 'packaging')
                return;
            if (!this.selection.dataVersion)
                return action();
            const generation = ++this.operationGeneration;
            const context = this.dataContext;
            const signature = this.rootSignature;
            const mode = this.relationMode;
            const state = this.state;
            const controller = new AbortController();
            this.rootController = controller;
            this.state = 'checking';
            const current = () => this.currentOperation(generation, context, signature, mode);
            try {
                await validateTargetedPartExport({
                    client: axios, dataVersion: this.selection.dataVersion, signal: controller.signal,
                });
                if (!current())
                    return;
                this.state = state;
                return action();
            } catch (error) {
                if (current())
                    this.failPreparation(error);
            } finally {
                if (this.rootController === controller)
                    this.rootController = null;
            }
        },
        generateArchive() {
            return this.withValidatedSelection(() => this.createArchive());
        },
        downloadArchive() {
            return this.withValidatedSelection(() => {
                if (!this.downloadUrl)
                    return;
                const link = document.createElement('a');
                link.href = this.downloadUrl;
                link.download = this.downloadFileName;
                document.body.append(link);
                try {
                    link.click();
                } finally {
                    link.remove();
                }
            });
        },
        resetPreview() {
            this.clearPreview(true);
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
        <progress :value="batchProgress?.completed" :max="batchProgress?.total"></progress>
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
                <small v-if="activeSelection.scope.expectedCounts &&
                    activeSelection.scope.expectedCounts[name] !== activeSelection.counts[name]">
                    {{ $t('partSelectionExport.Expected count', {count: activeSelection.scope.expectedCounts[name]}) }}
                </small>
            </div>
        </div>

        <p v-if="includeContextExpanded && expandedAdditions" class="part-selectionExport-additions">
            {{ $t('partSelectionExport.Expanded additions', expandedAdditions) }}
        </p>
        <p v-if="activeSelection.dataVersion">
            {{ $t('partSelectionExport.Index version', {version: activeSelection.dataVersion.indexVersion}) }}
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

        <details v-if="previewIssues.length">
            <summary>{{ $t('partSelectionExport.Missing details') }}</summary>
            <ul class="part-selectionExport-failures">
                <li v-for="(issue, position) in previewIssues" :key="position">
                    {{ issue.label }} {{ issue.ID ?? '' }} {{ issue.recordID ?? '' }}
                    <span v-if="issue.sourcePosition != null && !issue.recordID">
                        {{ $t('partSelectionExport.Source row', {position: issue.sourcePosition}) }}
                    </span>
                    {{ $t('partSelectionExport.Partial item', {
                        reason: $te('partSelectionExport.issueReasons.' + issue.error)
                            ? $t('partSelectionExport.issueReasons.' + issue.error) : issue.error,
                    }) }}
                </li>
            </ul>
            <p>{{ $t('partSelectionExport.Missing details in manifest') }}</p>
        </details>

        <div class="part-selectionExport-actions">
            <button
                type="button"
                class="part-selectionExport-primary"
                :disabled="isPreparing || state === 'packaging'"
                @click="generateArchive">
                {{ $t('partSelectionExport.Generate') }}
            </button>
            <button
                type="button"
                :disabled="isPreparing || state === 'packaging'"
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
        <button
            v-if="activeSelection?.dataVersion"
            type="button"
            class="gpcs-button gpcs-button--primary"
            :disabled="isPreparing"
            @click="downloadArchive">
            {{ $t('partSelectionExport.Download') }}
        </button>
        <a
            v-else
            class="button-upload"
            :href="downloadUrl"
            :download="downloadFileName">
            {{ $t('partSelectionExport.Download') }}
        </a>
        <span>{{ downloadFileName }}</span>
    </div>
</section>
</template>
