<script>
import axios from 'axios';
import { markRaw } from 'vue';
import { createRelationshipQuery } from '@/utils/gpcsRelationshipQuery.js';

const GROUPS = {
    part: [
        { kind: 'direct-records', count: 'directRecords' },
        { kind: 'structural-contexts', count: 'structuralContexts' },
        { kind: 'context-records', count: 'contextRecords' },
    ],
    context: [
        { kind: 'records', count: 'records' },
        { kind: 'structural-parts', count: 'structuralParts' },
    ],
};

export default {
    props: {
        entityType: { type: String, required: true },
        ID: { type: String, required: true },
    },
    data() {
        return {
            query: null, controller: null, generation: 0, selected: '', groups: {},
            counts: null, indexVersion: null, versionChanged: false,
        };
    },
    computed: {
        definitions() { return GROUPS[this.entityType]; },
        active() { return this.groups[this.selected] || {}; },
        isRecordGroup() { return !this.selected.startsWith('structural-'); },
        copy() {
            return String(this.$i18n.locale).toLowerCase().startsWith('zh') ? {
                title: '关联数据', refresh: '刷新关联', loading: '正在加载关联数据…', retry: '重试',
                'direct-records': '直接测量记录', 'structural-contexts': '使用背景',
                'context-records': '背景相关实验记录', records: '使用记录', 'structural-parts': '结构元件',
                direct: '这些记录直接引用当前元件。',
                structuralContexts: '这些背景的结构中包含当前元件。',
                expanded: '这些记录来自包含当前元件的背景；已包含当前元件直接测量记录的实验不在此列。',
                contextRecords: '这些记录直接引用当前背景。',
                structuralParts: '当前背景结构中引用的元件。',
                unavailable: '关联查询暂不可用。请稍后重试，或联系管理员检查关联服务。',
                failed: '关联数据加载失败，请重试。',
                invalid: '服务器返回的关联数据格式不兼容，请联系管理员。',
                empty: '当前类别没有关联数据。', partial: '部分关联对象信息缺失，已有记录仍保留。',
                changed: '关联数据已更新，已重新从第一页显示。',
                viewAll: '查看全部（每页 10 条）', previous: '上一页', next: '下一页',
                experiment: '实验', record: '记录', measurement: '测量', context: '背景',
                method: '方法', part: '元件', parts: '记录元件', missing: '信息缺失',
            } : {
                title: 'Relationships', refresh: 'Refresh relationships', loading: 'Loading relationships…', retry: 'Retry',
                'direct-records': 'Direct measurement records', 'structural-contexts': 'Structural contexts',
                'context-records': 'Context-related experiment records', records: 'Usage records', 'structural-parts': 'Structural parts',
                direct: 'These records reference this part directly.',
                structuralContexts: 'These contexts contain this part in their structure.',
                expanded: 'Records from contexts containing this part. Experiments with direct measurement records for this part are excluded.',
                contextRecords: 'These records reference this context directly.',
                structuralParts: 'Parts referenced in this context’s structure.',
                unavailable: 'Relationship queries are unavailable. Retry later or ask an administrator to check the relationship service.',
                failed: 'Could not load relationships. Please retry.',
                invalid: 'The server returned an incompatible relationship response. Please contact an administrator.',
                empty: 'No relationships in this group.', partial: 'Some linked information is missing; available records are retained.',
                changed: 'Relationships changed. Results have restarted from the first page.',
                viewAll: 'View all (10 per page)', previous: 'Previous', next: 'Next',
                experiment: 'Experiment', record: 'Record', measurement: 'Measurement', context: 'Context',
                method: 'Method', part: 'Part', parts: 'Record parts', missing: 'Missing information',
            };
        },
        explanation() {
            return this.copy[{
                'direct-records': 'direct', 'structural-contexts': 'structuralContexts',
                'context-records': 'expanded', records: 'contextRecords', 'structural-parts': 'structuralParts',
            }[this.selected]];
        },
        errorText() {
            const error = this.active.error;
            if (!error) return '';
            if (error.code === 'INVALID_RELATIONSHIP_RESPONSE') return this.copy.invalid;
            return [404, 405, 501, 503].includes(error.response?.status)
                ? this.copy.unavailable : this.copy.failed;
        },
        range() {
            const page = this.active.data?.pagination;
            if (!page) return '';
            const start = page.total ? (page.page - 1) * page.pageSize + 1 : 0;
            return `${start}–${Math.min(page.page * page.pageSize, page.total)} / ${page.total}`;
        },
    },
    watch: {
        ID() { this.reset(); },
        entityType() { this.reset(); },
    },
    created() {
        // No verified dataset/session identity is exposed by the app. Keep this
        // mounted consumer in non-caching mode instead of guessing from origin.
        this.query = markRaw(createRelationshipQuery({ client: axios }));
    },
    mounted() { this.reset(); },
    beforeUnmount() {
        this.cancelPending();
        this.query.invalidate();
    },
    methods: {
        clearGroups() {
            this.groups = Object.fromEntries(this.definitions.map(({ kind }) => [kind, {
                data: null, loading: false, error: null, requested: { page: 1, pageSize: 3 },
            }]));
        },
        cancelPending() {
            this.generation += 1;
            this.controller?.abort();
            this.controller = null;
            for (const group of Object.values(this.groups)) group.loading = false;
        },
        reset(keepSelection = false) {
            this.cancelPending();
            this.query.invalidate();
            this.clearGroups();
            this.counts = null;
            this.indexVersion = null;
            this.versionChanged = false;
            if (!keepSelection || !this.groups[this.selected]) this.selected = this.definitions[0].kind;
            this.loadPage(1, 3);
        },
        selectGroup(kind) {
            if (kind === this.selected) return;
            this.cancelPending();
            this.selected = kind;
            if (!this.active.data || this.active.error) this.loadPage(1, 3);
        },
        async loadPage(page, pageSize) {
            this.cancelPending();
            const generation = this.generation;
            const kind = this.selected;
            this.controller = markRaw(new AbortController());
            this.groups[kind].loading = true;
            this.groups[kind].error = null;
            this.groups[kind].requested = { page, pageSize };
            try {
                const data = await this.query.load({
                    entityType: this.entityType, ID: this.ID, kind, page, pageSize,
                    signal: this.controller.signal,
                });
                if (generation !== this.generation) return;
                if (data.versionChanged || (this.indexVersion !== null && this.indexVersion !== data.indexVersion)) {
                    this.clearGroups();
                    this.counts = null;
                    this.indexVersion = data.indexVersion;
                    this.versionChanged = true;
                    if (page !== 1) {
                        await this.loadPage(1, pageSize);
                        return;
                    }
                }
                this.indexVersion = data.indexVersion;
                this.counts = data.counts;
                this.groups[kind].data = data;
                this.groups[kind].requested = { page, pageSize };
            } catch (error) {
                if (generation !== this.generation || error.name === 'AbortError' || error.code === 'ERR_CANCELED') return;
                // A failed request can mean the shared index is dirty. Previously
                // loaded groups must be checked again before showing their rows.
                this.clearGroups();
                this.groups[kind].requested = { page, pageSize };
                this.groups[kind].error = markRaw(error);
                this.counts = null;
            } finally {
                if (generation === this.generation) this.groups[kind].loading = false;
            }
        },
        retry() { this.loadPage(this.active.requested.page, this.active.requested.pageSize); },
        missing(item, type, ID) {
            if (type === 'part' && Array.isArray(item.missingPartIDs))
                return item.missingPartIDs.some(partID => String(partID) === String(ID));
            return ID === null || ID === undefined || ID === '' ||
                item.missing.some(value => value === type || value === `${type}:${ID}`);
        },
        measurement(item) {
            return [item.name, item.value, item.unit]
                .filter(value => value !== null && value !== undefined && value !== '').join(' ') || '—';
        },
    },
};
</script>

<template>
<section class="detail-section relationship-browser">
    <div class="detail-sectionHeader">
        <h3>{{ copy.title }}</h3>
        <button type="button" :disabled="active.loading" @click="reset(true)">{{ copy.refresh }}</button>
    </div>
    <div class="detail-sectionBody">
        <div class="relationship-browser-groups" role="group" :aria-label="copy.title">
            <button v-for="group in definitions" :key="group.kind" type="button"
                :aria-pressed="selected === group.kind" @click="selectGroup(group.kind)">
                {{ copy[group.kind] }} <span>({{ counts?.[group.count] ?? '—' }})</span>
            </button>
        </div>
        <p class="relationship-browser-explanation">{{ explanation }}</p>
        <div aria-live="polite" :aria-busy="active.loading">
            <p v-if="active.loading" role="status">{{ copy.loading }}</p>
            <p v-if="errorText" class="relationship-browser-error" role="alert">
                {{ errorText }} <button type="button" @click="retry">{{ copy.retry }}</button>
            </p>
            <p v-if="versionChanged">{{ copy.changed }}</p>
            <template v-if="active.data && !active.error && !active.loading">
                <p v-if="active.data.partial">{{ copy.partial }}</p>
                <p v-if="!active.data.items.length" class="detail-emptyState">{{ copy.empty }}</p>
                <div v-else class="table-scroll">
                    <table v-if="isRecordGroup" class="relationship-browser-records">
                        <thead><tr>
                            <th>{{ copy.experiment }}</th><th>{{ copy.record }}</th><th>{{ copy.measurement }}</th>
                            <th v-if="entityType === 'part'">{{ copy.context }}</th>
                            <th>{{ copy.method }}</th><th v-if="entityType === 'context'">{{ copy.parts }}</th>
                        </tr></thead>
                        <tbody><tr v-for="item in active.data.items" :key="item.key">
                            <td>
                                <RouterLink v-if="!missing(item, 'experiment', item.experimentID)"
                                    :to="{ name: 'experiment', params: { ID: item.experimentID } }">
                                    {{ item.experimentName || item.experimentID }}
                                </RouterLink>
                                <span v-else>{{ item.experimentID }} ({{ copy.missing }})</span>
                            </td>
                            <td>{{ item.recordID ?? `#${item.recordIndex}` }}</td>
                            <td>{{ measurement(item) }}</td>
                            <td v-if="entityType === 'part'">
                                <RouterLink v-if="!missing(item, 'context', item.contextID)"
                                    :to="{ name: 'context', params: { ID: item.contextID } }">
                                    {{ item.contextName || item.contextID }}
                                </RouterLink>
                                <span v-else-if="item.contextID != null">{{ item.contextID }} ({{ copy.missing }})</span>
                                <span v-else>—</span>
                            </td>
                            <td>
                                <RouterLink v-if="!missing(item, 'method', item.methodID)"
                                    :to="{ name: 'method', params: { ID: item.methodID } }">
                                    {{ item.methodName || item.methodID }}
                                </RouterLink>
                                <span v-else-if="item.methodID != null">{{ item.methodID }} ({{ copy.missing }})</span>
                                <span v-else>—</span>
                            </td>
                            <td v-if="entityType === 'context'">
                                <div v-if="item.partIDs.length" class="relationship-browser-partLinks">
                                    <template v-for="partID in item.partIDs" :key="partID">
                                        <RouterLink v-if="!missing(item, 'part', partID)"
                                            :to="{ name: 'part', params: { ID: partID } }">{{ partID }}</RouterLink>
                                        <span v-else>{{ partID }} ({{ copy.missing }})</span>
                                    </template>
                                </div>
                                <span v-else>—</span>
                            </td>
                        </tr></tbody>
                    </table>
                    <table v-else>
                        <thead><tr><th>{{ entityType === 'part' ? copy.context : copy.part }}</th></tr></thead>
                        <tbody><tr v-for="item in active.data.items" :key="item.contextID ?? item.partID">
                            <td v-if="entityType === 'part'">
                                <RouterLink v-if="!missing(item, 'context', item.contextID)"
                                    :to="{ name: 'context', params: { ID: item.contextID } }">
                                    {{ item.contextName || item.contextID }}
                                </RouterLink>
                                <span v-else>{{ item.contextID }} ({{ copy.missing }})</span>
                            </td>
                            <td v-else>
                                <RouterLink v-if="!missing(item, 'part', item.partID)"
                                    :to="{ name: 'part', params: { ID: item.partID } }">
                                    {{ item.partName || item.partID }}
                                </RouterLink>
                                <span v-else>{{ item.partID }} ({{ copy.missing }})</span>
                            </td>
                        </tr></tbody>
                    </table>
                </div>
                <div v-if="active.data.pagination.total > 0" class="relationship-browser-pagination">
                    <span>{{ range }}</span>
                    <button v-if="active.data.pagination.pageSize === 3 && active.data.pagination.hasMore"
                        type="button" @click="loadPage(1, 10)">{{ copy.viewAll }}</button>
                    <template v-if="active.data.pagination.pageSize === 10">
                        <button type="button" :disabled="active.data.pagination.page <= 1"
                            @click="loadPage(active.data.pagination.page - 1, 10)">{{ copy.previous }}</button>
                        <button type="button" :disabled="!active.data.pagination.hasMore"
                            @click="loadPage(active.data.pagination.page + 1, 10)">{{ copy.next }}</button>
                    </template>
                </div>
            </template>
        </div>
    </div>
</section>
</template>

<style scoped>
.relationship-browser,
.relationship-browser .detail-sectionBody {
    min-width: 0;
    max-width: 100%;
    grid-template-columns: minmax(0, 1fr);
}
.relationship-browser .detail-sectionBody > *,
.relationship-browser .table-scroll {
    min-width: 0;
    max-width: 100%;
}
.relationship-browser .table-scroll {
    width: 100%;
    overflow-x: auto;
}
.relationship-browser-groups,
.relationship-browser-pagination,
.relationship-browser-partLinks {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3, 0.75rem);
}
.relationship-browser-groups button {
    max-width: 100%;
    white-space: normal;
    overflow-wrap: anywhere;
}
.relationship-browser-groups button[aria-pressed="true"] {
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 0.3em;
}
.relationship-browser-explanation {
    color: var(--color-text-secondary);
    max-width: 62rem;
}
.relationship-browser-pagination { margin-top: var(--space-4, 1rem); }
.relationship-browser-records { min-width: 38rem; }
.relationship-browser-error button { margin-left: var(--space-2, 0.5rem); }
</style>
