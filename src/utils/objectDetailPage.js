import axios from 'axios';
import { markRaw } from 'vue';
import { createDetailState, createObjectDetailLoader, hasObjectID } from './objectDetailState.js';

export function objectDetailPage(kind) {
    return {
        props: { ID: String },
        data() { return { detailState: createDetailState(), detailLoader: null, pageGeneration: 0 }; },
        created() {
            this.detailLoader = markRaw(createObjectDetailLoader({ kind, state: this.detailState, get: (...args) => axios.get(...args) }));
            this.fetchItem();
        },
        beforeUnmount() { this.pageGeneration += 1; this.hidePreviews?.(); this.detailLoader.dispose(); },
        watch: {
            ID() { this.fetchItem(); },
            '$route.hash'() { this.restoreSection(); },
        },
        computed: {
            copy() {
                return String(this.$i18n.locale).startsWith('zh') ? {
                    loading: '正在读取…', error: '读取失败', empty: '未找到此对象。', retry: '重试',
                    context: '遗传背景', experiment: '实验', method: '方法', structure: '结构', note: '说明',
                    references: '参考资料', relationships: '关联数据', records: '实验记录', conditions: '全局条件',
                    steps: '操作步骤', methodLoading: '正在读取方法…', methodError: '方法读取失败。',
                    methodMissing: '未提供方法。', methodUnavailable: '未找到所引用的方法。',
                    noStructure: '暂无结构信息。', noRecords: '暂无实验记录。', noConditions: '暂无全局条件。', noSteps: '暂无操作步骤。',
                } : {
                    loading: 'Loading…', error: 'Unable to load this object', empty: 'Object not found.', retry: 'Retry',
                    context: 'Genetic context', experiment: 'Experiment', method: 'Method', structure: 'Structure', note: 'Description',
                    references: 'References', relationships: 'Related data', records: 'Experimental records', conditions: 'Global conditions',
                    steps: 'Operating steps', methodLoading: 'Loading method…', methodError: 'Unable to load the method.',
                    methodMissing: 'No method provided.', methodUnavailable: 'The referenced method was not found.',
                    noStructure: 'No structure provided.', noRecords: 'No experimental records.', noConditions: 'No global conditions provided.', noSteps: 'No operating steps provided.',
                };
            },
        },
        methods: {
            hasObjectID,
            async fetchItem() {
                const generation = ++this.pageGeneration;
                this.hidePreviews?.();
                await this.detailLoader.load(this.ID);
                if (generation === this.pageGeneration) this.restoreSection();
            },
            focusSection(id) { this.$nextTick(() => this.$el.querySelector(`#${id}`)?.focus({ preventScroll: true })); },
            async restoreSection() {
                const generation = this.pageGeneration;
                await this.$nextTick();
                if (generation !== this.pageGeneration || this.detailState.status !== 'ready') return;
                const section = this.sections.find(item => `#${item.id}` === this.$route.hash);
                if (!section) return;
                const target = this.$el.querySelector(`#${section.id}`);
                target?.focus({ preventScroll: true });
                target?.scrollIntoView({ block: 'start' });
            },
        },
    };
}
