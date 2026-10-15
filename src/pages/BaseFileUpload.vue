<script>
import axios from 'axios';
import BaseUpload from './BaseUpload.vue';
import FileUploader from '/src/components/FileUploader.vue';
import { clearPartSearchCache } from '@/utils/partSearch.js';
import { copyFormValue } from '@/utils/objectForm.js';

export default {
    extends: BaseUpload,
    components: { FileUploader },
    data() {
        return {
            fileTypes: [], fileTemplates: [], selectedFileType: null, selectedFiles: [], fileError: '',
            fileTypesLoading: false, fileTypesReady: false, fileTypesError: '', fileTypesRequest: 0,
            templatesLoading: false, templatesReady: false, templatesError: '', templatesRequest: 0
        };
    },
    computed: {
        formReady() { return this.fileTypesReady && this.templatesReady && this.metadataReady && !this.formLoading && !this.loadError; },
        formLoading() { return this.fileTypesLoading || this.templatesLoading || this.metadataLoading; },
        formBusy() { return this.isSubmitting || this.formLoading; },
        loadError() { return this.fileTypesError || this.templatesError || this.metadataLoadError; },
        errorLinks() {
            const links = this.metadataSpecs.filter(entry => this.validationErrors[entry.ID]).map(entry => ({ target: 'meta-' + entry.ID, label: entry.name + ': ' + this.validationErrors[entry.ID] }));
            if (this.operationError) links.push({ target: 'operation-fields', label: this.operationError });
            if (this.fileError) links.unshift({ target: 'upload-files', label: this.fileError });
            return links;
        },
        acceptedSuffixes() { return this.fileTypes.find(type => type.name === this.selectedFileType)?.acceptedSuffixes || []; },
        defaultSuffixes() { return this.fileTypes.find(type => type.name === this.selectedFileType)?.defaultSuffixes || []; },
        includeMultipleFiles() { return this.fileTypes.find(type => type.name === this.selectedFileType)?.multipleFiles || false; },
        templateUrlPrefix() { return '/static/template/' + this.entityType + '/' + this.selectedFileType + '/'; }
    },
    methods: {
        async fetchFileTypes() {
            const request = ++this.fileTypesRequest;
            this.fileTypesLoading = true; this.fileTypesReady = false; this.fileTypesError = '';
            try {
                const response = await axios.get('/api/' + this.entityType + '/specs/file');
                if (this.disposed || request !== this.fileTypesRequest) return;
                if (!Array.isArray(response.data.fileFormats) || !response.data.fileFormats.length) throw new Error('No formats');
                this.fileTypes = response.data.fileFormats;
                this.fileTypesReady = true;
            } catch (error) {
                if (!this.disposed && request === this.fileTypesRequest) this.fileTypesError = this.$t('upload.Failed to load file type specifications');
            } finally {
                if (!this.disposed && request === this.fileTypesRequest) this.fileTypesLoading = false;
            }
        },
        async fetchFileTemplates(fileType, preserveValues = false) {
            const request = ++this.templatesRequest;
            this.metadataRequest++; this.metadataLoading = false; this.metadataReady = false;
            this.templatesLoading = true; this.templatesReady = false; this.templatesError = ''; this.metadataLoadError = '';
            if (!fileType) { this.templatesLoading = false; return; }
            try {
                const response = await axios.get('/api/' + this.entityType + '/templates/' + fileType, { headers: { 'Accept-Language': this.$i18n.locale } });
                if (this.disposed || request !== this.templatesRequest) return;
                if (!Array.isArray(response.data)) throw new Error('Invalid templates');
                this.fileTemplates = response.data;
                this.templatesReady = true;
                await this.fetchMetadataSpecs(fileType, preserveValues);
            } catch (error) {
                if (!this.disposed && request === this.templatesRequest) this.templatesError = this.$t('upload.Failed to load template files');
            } finally {
                if (!this.disposed && request === this.templatesRequest) this.templatesLoading = false;
            }
        },
        fetchMetadataSpecs(fileType = this.selectedFileType, preserveValues = false) {
            if (!fileType) return;
            return this.loadMetadata('/api/' + this.entityType + '/specs/metadata/' + fileType, preserveValues);
        },
        async retryLoad() {
            if (!this.fileTypesReady) await this.fetchFileTypes();
            if (this.fileTypesReady && this.selectedFileType) await this.fetchFileTemplates(this.selectedFileType, true);
        },
        validate() { return this.submit(); },
        validatePart() { return this.submit(); },
        validateMethod() { return this.submit(); },
        async validateFiles(files) {
            for (const file of files) {
                try { await file.slice(0, 1).arrayBuffer(); }
                catch (error) { throw new Error(this.$t('upload.File _fileName_ not accessible; please reselect the file to upload', { fileName: file.name })); }
            }
        },
        async submit() {
            if (this.isSubmitting || !this.formReady) return;
            this.fileError = '';
            const valid = this.validateMetadata();
            const files = this.selectedFileType === 'INPUT' ? [] : [...(this.$refs.fileUploader?.files || [])];
            if (this.selectedFileType !== 'INPUT' && !files.length) this.fileError = this.$t('upload.Please select at least one file to upload');
            if (!valid || this.fileError) {
                this.setStatus(this.formText('Check the fields below before submitting.', '请检查以下字段后再提交。'), 'error');
                this.$nextTick(() => this.focusError(this.errorLinks[0]?.target));
                return;
            }
            // Snapshot before the first await: controls and the payload stay stable through preflight.
            const data = { fileType: this.selectedFileType, metadata: this.metadataPayload() };
            if (this.entityType === 'method' && data.fileType === 'INPUT') data.operations = copyFormValue(this.operations || []);
            this.selectedFiles = files;
            this.isSubmitting = true; this.setStatus(this.formText('Checking files and submitting…', '正在检查文件并提交…'));
            let preflight = true;
            try {
                await this.validateFiles(files);
                if (this.disposed) return;
                preflight = false;
                const form = new FormData();
                form.append('data', JSON.stringify(data));
                for (const file of files) form.append('files', file);
                const response = await axios.post('/api/' + this.entityType + '/register', form);
                if (this.disposed) return;
                if (typeof response.data?.message !== 'string') {
                    this.setStatus(this.formText('The server returned an unexpected response. Check the record before submitting again.', '服务器返回格式异常，请核对记录后再决定是否重新提交。'), 'error');
                    return;
                }
                if (response.data.message) this.setStatus(this.$t('upload.Error: _message_', { message: response.data.message }), 'error');
                else {
                    if (this.entityType === 'part') clearPartSearchCache();
                    this.setStatus(this.$t('upload.Files uploaded successfully'), 'success');
                }
            } catch (error) {
                if (this.disposed) return;
                if (preflight) { this.fileError = error.message; this.$nextTick(() => this.focusError('upload-files')); }
                this.setStatus(preflight ? this.fileError : this.$t('upload.Failed to upload files'), 'error');
            } finally { if (!this.disposed) this.isSubmitting = false; }
        },
        syncFileError() {
            this.$el?.querySelectorAll?.('#upload-files input[type="file"]').forEach(input => {
                input.setAttribute('aria-invalid', String(Boolean(this.fileError)));
                if (this.fileError) input.setAttribute('aria-describedby', 'upload-file-error');
                else input.removeAttribute('aria-describedby');
            });
        }
    },
    mounted() { this.fetchFileTypes(); },
    beforeUnmount() { this.fileTypesRequest++; this.templatesRequest++; },
    watch: {
        fileError() { this.$nextTick(this.syncFileError); },
        selectedFileType(newVal, oldVal) {
            if (newVal === oldVal) return;
            this.metadataSpecs = []; this.fileTemplates = [];
            if (this.metadataInput) this.metadataInput.values = {};
            this.selectedFiles = []; this.fileError = ''; this.resetValidationState(); this.setStatus('');
            this.fetchFileTemplates(newVal);
        },
        '$i18n.locale'(newVal, oldVal) {
            if (newVal !== oldVal && this.selectedFileType) this.fetchFileTemplates(this.selectedFileType, true);
        }
    }
};
</script>
