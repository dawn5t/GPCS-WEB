<script>
import axios from 'axios';
import BaseUpload from './BaseUpload.vue';
import { copyFormValue } from '@/utils/objectForm.js';
import { clearPartSearchCache } from '@/utils/partSearch.js';

export default {
    extends: BaseUpload,
    props: { ID: String },
    data() {
        return {
            item: {}, itemLoading: false, itemReady: false, itemError: '', itemRequest: 0,
            readbackLoading: false, readbackError: '', readbackItem: null, readbackRequest: 0,
            savedID: null, saveRequest: 0
        };
    },
    computed: {
        formReady() { return this.itemReady && this.metadataReady && !this.formLoading && !this.loadError; },
        formLoading() { return this.itemLoading || this.metadataLoading; },
        formBusy() { return this.isSubmitting || this.formLoading || this.readbackLoading || Boolean(this.readbackError); },
        loadError() { return this.itemError || this.metadataLoadError; }
    },
    methods: {
        async fetchItem() {
            const request = ++this.itemRequest, id = this.ID;
            this.metadataRequest++; this.metadataLoading = false; this.metadataReady = false;
            this.itemLoading = true; this.itemReady = false; this.itemError = ''; this.metadataLoadError = '';
            try {
                const response = await axios.get('/api/' + this.entityType + '/detail/' + id, { headers: { 'Accept-Language': this.$i18n.locale } });
                if (this.disposed || request !== this.itemRequest || id !== this.ID) return;
                this.item = response.data;
                this.itemReady = true;
                await this.fetchMetadataSpecs(false);
            } catch (error) {
                if (!this.disposed && request === this.itemRequest && id === this.ID) this.itemError = this.$t('update.Failed to load item details');
            } finally {
                if (!this.disposed && request === this.itemRequest && id === this.ID) this.itemLoading = false;
            }
        },
        fetchMetadataSpecs(preserveValues = false) {
            return this.loadMetadata('/api/' + this.entityType + '/specs/update/' + this.ID, preserveValues);
        },
        retryLoad() { return this.itemReady ? this.fetchMetadataSpecs(true) : this.fetchItem(); },
        async retryReadback() {
            if (!this.savedID || this.readbackLoading) return;
            return this.readSavedItem(this.savedID);
        },
        async readSavedItem(id) {
            const request = ++this.readbackRequest;
            this.readbackLoading = true; this.readbackError = '';
            try {
                const response = await axios.get('/api/' + this.entityType + '/detail/' + id, { headers: { 'Accept-Language': this.$i18n.locale } });
                if (this.disposed || request !== this.readbackRequest || id !== this.ID) return;
                this.readbackItem = response.data;
                this.setStatus(this.formText('Saved. The current record was read back successfully.', '已保存，并已成功回读当前记录。'), 'success');
            } catch (error) {
                if (this.disposed || request !== this.readbackRequest || id !== this.ID) return;
                this.readbackError = this.formText('Saved, but the current record could not be read back. Retry reading to confirm the saved state. Your update will not be submitted again.', '已保存，但未能回读当前记录。请重试读取以确认保存状态，不会重复提交更新。');
                this.setStatus('', 'info');
            } finally {
                if (!this.disposed && request === this.readbackRequest && id === this.ID) this.readbackLoading = false;
            }
        },
        async submit() {
            if (this.isSubmitting || this.readbackLoading || this.readbackError || !this.formReady || !this.validateMetadata()) return;
            const id = this.ID, request = ++this.saveRequest;
            const data = { ID: id, metadata: this.metadataPayload(), references: copyFormValue(this.item.references || []) };
            if (this.entityType === 'method') data.operations = copyFormValue(this.item.operations || []);
            this.isSubmitting = true; this.savedID = null; this.readbackItem = null; this.readbackError = '';
            this.setStatus(this.formText('Saving…', '正在保存…'));
            try {
                const response = await axios.post('/api/' + this.entityType + '/update', data);
                if (this.disposed || request !== this.saveRequest || id !== this.ID) return;
                if (typeof response.data?.message !== 'string') {
                    this.setStatus(this.formText('The server returned an unexpected response. Check the record before submitting again.', '服务器返回格式异常，请核对记录后再决定是否重新提交。'), 'error');
                    return;
                }
                if (response.data.message) {
                    this.setStatus(this.$t('update.Error: _message_', { message: response.data.message }), 'error');
                    return;
                }
                this.savedID = id;
                if (this.entityType === 'part') clearPartSearchCache();
                this.setStatus(this.formText('Saved. Reading the current record…', '已保存，正在回读当前记录…'));
                await this.readSavedItem(id);
            } catch (error) {
                if (!this.disposed && request === this.saveRequest && id === this.ID) this.setStatus(this.$t('update.Failed to update the item'), 'error');
            } finally {
                if (!this.disposed && request === this.saveRequest && id === this.ID) this.isSubmitting = false;
            }
        }
    },
    mounted() { this.fetchItem(); },
    beforeUnmount() { this.itemRequest++; this.readbackRequest++; this.saveRequest++; },
    watch: {
        ID(newVal, oldVal) {
            if (newVal === oldVal) return;
            this.saveRequest++; this.readbackRequest++; this.isSubmitting = false; this.readbackLoading = false;
            this.savedID = null; this.readbackItem = null; this.readbackError = ''; this.item = {};
            if (this.metadataInput) this.metadataInput.values = {};
            this.resetValidationState(); this.setStatus(''); this.fetchItem();
        },
        '$i18n.locale'(newVal, oldVal) {
            if (newVal === oldVal) return;
            if (this.itemReady) this.fetchMetadataSpecs(true);
            else this.fetchItem();
            if (this.savedID) this.readSavedItem(this.savedID);
        }
    }
};
</script>
