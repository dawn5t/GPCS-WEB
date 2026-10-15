<script>
import axios from 'axios';
import PageHeader from '@/components/PageHeader.vue';
import FormFeedback from '@/components/FormFeedback.vue';
import { copyFormValue, metadataErrors, formMetadata } from '@/utils/objectForm.js';
import '@/assets/ObjectForm.css';

export default {
    components: { PageHeader, FormFeedback },
    data() {
        return {
            entityType: '', metadataInput: null, metadataSpecs: [], isSubmitting: false,
            status: '', statusKind: 'info', validationErrors: {}, validationMessage: '', operationError: '',
            metadataLoading: false, metadataReady: false, metadataLoadError: '', metadataRequest: 0,
            disposed: false
        };
    },
    computed: {
        formReady() { return this.metadataReady && !this.metadataLoading && !this.metadataLoadError; },
        formBusy() { return this.isSubmitting || this.metadataLoading; },
        errorLinks() {
            const links = this.metadataSpecs.filter(entry => this.validationErrors[entry.ID]).map(entry => ({
                target: 'meta-' + entry.ID, label: entry.name + ': ' + this.validationErrors[entry.ID]
            }));
            if (this.operationError) links.push({ target: 'operation-fields', label: this.operationError });
            return links;
        }
    },
    methods: {
        formText(en, zh) { return String(this.$i18n.locale).startsWith('zh') ? zh : en; },
        resetValidationState() { this.validationErrors = {}; this.validationMessage = ''; this.operationError = ''; },
        setStatus(message = '', kind = 'info') { this.status = message; this.statusKind = kind; },
        async fetchMetadataSpecs(preserveValues = false) {
            return this.loadMetadata('/api/' + this.entityType + '/specs/metadata/', preserveValues);
        },
        async loadMetadata(url, preserveValues = false) {
            const request = ++this.metadataRequest;
            this.metadataLoading = true; this.metadataReady = false; this.metadataLoadError = '';
            try {
                const response = await axios.get(url, { headers: { 'Accept-Language': this.$i18n.locale } });
                if (this.disposed || request !== this.metadataRequest) return false;
                if (!Array.isArray(response.data)) throw new Error('Invalid specifications');
                this.metadataSpecs = response.data;
                await this.$nextTick();
                if (this.disposed || request !== this.metadataRequest) return false;
                const values = this.metadataInput?.values;
                if (!values) throw new Error('Metadata input unavailable');
                for (const entry of this.metadataSpecs) {
                    if (preserveValues && Object.prototype.hasOwnProperty.call(values, entry.ID)) continue;
                    values[entry.ID] = copyFormValue(entry.default);
                }
                this.metadataReady = true;
                return true;
            } catch (error) {
                if (!this.disposed && request === this.metadataRequest) this.metadataLoadError = this.$t('upload.Failed to load metadata specifications');
                return false;
            } finally {
                if (!this.disposed && request === this.metadataRequest) this.metadataLoading = false;
            }
        },
        validateMetadata() {
            this.resetValidationState();
            if (!this.formReady || !this.metadataInput?.values) return false;
            this.validationErrors = metadataErrors(this.metadataSpecs, this.metadataInput.values, (kind, entry) => {
                if (kind === 'required') return this.$t('upload.Missing mandatory field: _entryName_', { entryName: entry.name });
                if (kind === 'integer') return this.formText('Enter a whole number.', '请输入整数。');
                if (kind === 'number') return this.formText('Enter a finite number.', '请输入有效数字。');
                return this.formText('Enter a list with no blank items.', '请填写列表，列表项不能为空。');
            });
            if (this.entityType === 'method') {
                const operations = 'selectedFileType' in this ? (this.selectedFileType === 'INPUT' ? this.operations : []) : this.item?.operations;
                if ((operations || []).some(step => !String(step.name || '').trim() || !String(step.description || '').trim()))
                    this.operationError = this.formText('Each operating step needs a name and description.', '每个操作步骤都需要名称和说明。');
            }
            if (!Object.keys(this.validationErrors).length && !this.operationError) return true;
            this.validationMessage = this.formText('Check the fields below before submitting.', '请检查以下字段后再提交。');
            this.setStatus(this.validationMessage, 'error');
            this.$nextTick(() => this.focusError(this.errorLinks[0]?.target));
            return false;
        },
        focusError(target) {
            const element = this.$el?.querySelector?.('[id="' + target + '"]');
            if (!element) return;
            const details = element.closest('details');
            if (details) details.open = true;
            const input = element.matches('input, select, textarea, button') ? element : element.querySelector('input, select, textarea, button');
            (input || element).focus();
        },
        metadataPayload() { return formMetadata(this.metadataSpecs, this.metadataInput.values); },
        retryLoad() { return this.fetchMetadataSpecs(true); },
        async submit() {}
    },
    watch: {
        '$i18n.locale'(newVal, oldVal) {
            if (newVal === oldVal || !this.metadataInput || 'selectedFileType' in this || 'ID' in this) return;
            this.fetchMetadataSpecs(true);
        }
    },
    beforeUnmount() { this.disposed = true; this.metadataRequest++; }
};
</script>
