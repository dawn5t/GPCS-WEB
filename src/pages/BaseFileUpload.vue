<script>
import axios from 'axios';
import BaseUpload from './BaseUpload.vue';
import FileUploader from '/src/components/FileUploader.vue';
import { clearPartSearchCache } from '@/utils/partSearch.js';

export default {
    extends: BaseUpload, 
    components: {
        FileUploader
    },
    data() {
        return {
            fileTypes: [],
            fileTemplates: [],
            selectedFileType: null,
            selectedFiles: []
        };
    },
    methods: {
        async fetchFileTypes() {
            try {
                const response = await axios.get('/api/' + this.entityType + '/specs/file');
                this.fileTypes = response.data.fileFormats;
            } catch (error) {
                console.error('Error fetching file types:', error);
                this.setStatus(this.$t('upload.Failed to load file type specifications'),
                               'error');
            }
        },
        async fetchFileTemplates(fileType, preserveValues = false) {
            const config = {headers: {'Accept-Language': this.$i18n.locale}};
            const url = '/api/' + this.entityType + '/templates/' + fileType;
            try {
                const response = await axios.get(url, config);
                this.fileTemplates = response.data;
                this.fetchMetadataSpecs(fileType, preserveValues);
            } catch (error) {
                console.error('Error fetching file templates:', error);
                this.setStatus(this.$t('upload.Failed to load template files'),
                               'error');
            }
        },
        async fetchMetadataSpecs(fileType, preserveValues = false) {
            if (fileType == null)
                return;
            if (!this.metadataInput)
                return;

            const config = {headers: {'Accept-Language': this.$i18n.locale}};
            const url = '/api/' + this.entityType + '/specs/metadata/' + fileType;
            try {
                const response = await axios.get(url, config);
                this.metadataSpecs = response.data;
                for (const entry of this.metadataSpecs)
                {
                    if (preserveValues && entry.ID in this.metadataInput.values)
                        continue;
                    this.metadataInput.values[entry.ID] = entry.default;
                }
            } catch (error) {
                console.error('Error fetching metadata for ' + fileType, error);
                this.setStatus(this.$t('upload.Failed to load metadata specifications'),
                               'error');
            }
        },
        validate() {
            if (!this.validateMetadata())
                return;
            
            this.selectedFiles = this.$refs.fileUploader.files;
            if (this.selectedFiles.length == 0)
            {
                this.setStatus(this.$t('upload.Please select at least one file to upload'),
                               'error');
                return;
            }
            this.setStatus('');
            this.validateFiles(
                this.selectedFiles,
                this.submit,
                (fileName) => {
                    this.setStatus(
                        this.$t('upload.File _fileName_ not accessible; please reselect the file to upload',
                                {fileName: fileName}),
                        'error'
                    );
                }
            );
        },
        validateFiles(files, onSuccess, onError) {
            if (files.length == 0)
            {
                onSuccess();
                return;
            }
            const file = files[0];
            file.slice(0, 1).arrayBuffer().then(
                () => { 
                    this.validateFiles(files.slice(1), onSuccess, onError);
            }).catch(
                (e) => {
                    if (e instanceof DOMException)
                        onError(file.name);
            });
        },
        async submit() {
            this.isSubmitting = true;
            
            let metadata = [];
            for (const ID in this.metadataInput.values)
                metadata.push({ID: ID, value: this.metadataInput.values[ID]});
            
            let form = new FormData();
            form.append('data', 
                        JSON.stringify({
                            fileType: this.selectedFileType,
                            metadata: metadata}));
            for (const file of this.selectedFiles)
                form.append('files', file);

            try {
                const response = await axios.post('/api/' + this.entityType + 
                                                  '/register', form);
                if (response.data.message.length > 0)
                    this.setStatus(this.$t('upload.Error: _message_',
                                           {message: response.data.message}),
                                   'error');
                else
                {
                    if (this.entityType == 'part')
                        clearPartSearchCache();
                    this.setStatus(this.$t('upload.Files uploaded successfully'),
                                   'success');
                }
            } catch (error) {
                console.error('Error submitting data:', error);
                this.setStatus(this.$t('upload.Failed to upload files'),
                               'error');
            } finally {
                this.isSubmitting = false;
            }
        }
    },
    computed: {
        acceptedSuffixes() {
            return this.fileTypes.find(type => type.name === this.selectedFileType)?.acceptedSuffixes || [];
        },
        defaultSuffixes() {
            for (let type of this.fileTypes)
            {
                if (type.name == this.selectedFileType)
                    return type.defaultSuffixes;
            }
            return [];
        },
        includeMultipleFiles() {
            for (let type of this.fileTypes)
            {
                if (type.name == this.selectedFileType)
                    return type.multipleFiles;
            }
            return false;
        },
        templateUrlPrefix() {
            return '/static/template/' + this.entityType + '/' + this.selectedFileType + '/';
        }
    },
    mounted() {
        this.fetchFileTypes();
    },
    watch: {
        selectedFileType(newVal, oldVal) {
            if (newVal !== oldVal)
            {
                this.fetchFileTemplates(newVal);
                this.selectedFiles = [];
                this.status = '';
            }
        },
        '$i18n.locale'(newVal, oldVal) {
            if (newVal === oldVal || !this.selectedFileType)
                return;
            this.resetValidationState();
            this.setStatus('');
            this.fetchFileTemplates(this.selectedFileType, true);
        }
    }
};
</script>
