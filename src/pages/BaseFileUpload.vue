<script>
import axios from 'axios';
import BaseUpload from './BaseUpload.vue';
import FileUploader from '/src/components/FileUploader.vue';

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
            }
        },
        async fetchFileTemplates(fileType) {
            const config = {headers: {'Accept-Language': this.$i18n.locale}};
            const url = '/api/' + this.entityType + '/templates/' + fileType;
            try {
                const response = await axios.get(url, config);
                this.fileTemplates = response.data;
            } catch (error) {
                console.error('Error fetching file templates:', error);
            }
        },
        async fetchMetadataSpecs(fileType) {
            if (fileType == null) return;

            const config = {headers: {'Accept-Language': this.$i18n.locale}};
            const url = '/api/' + this.entityType + '/specs/metadata/' + fileType;
            try {
                const response = await axios.get(url, config);
                this.metadataSpecs = response.data;
                for (const entry of this.metadataSpecs)
                    this.$refs.metadataInput.values[entry.ID] = entry.default;
            } catch (error) {
                console.error('Error fetching metadata for ' + fileType, error);
            }
        },
        async validate() {
            this.metadata = this.$refs.metadataInput.values;
            if (!this.metadata || !this.selectedFileType) return;
            for (const entry of this.metadataSpecs)
            {
                if (entry.mandatory && !this.metadata[entry.ID])
                {
                    alert(this.$t('upload.Missing mandatory field: _entryName_', 
                             {entryName: entry.name}));
                    return;
                }
            }
            
            this.selectedFiles = this.$refs.fileUploader.files;
            if (this.selectedFiles.length === 0)
            {
                alert(this.$t('upload.Please select at least one file to upload'));
                return;
            }
            this.validateFiles(
                this.selectedFiles,
                this.submit,
                (fileName) => {
                    alert(this.$t('upload.File _fileName_ not accessible; please reselect the file to upload',
                                  {fileName: fileName}));
                }
            );
        },
        validateFiles(files, onSuccess, onError) {
            if (files.length == 0)
                onSuccess();
            const file = files[0];
            file.slice(0, 1).arrayBuffer().then(
                () => { 
                    this.validateFiles(files.slice(1, -1), onSuccess, onError);
            }).catch(
                (e) => {
                    if (e instanceof DOMException)
                        onError(file.name);
            });
        },
        async submit() {
            this.isSubmitting = true;
            
            let metadata = [];
            for (const ID in this.metadata)
                metadata.push({ID: ID, value: this.metadata[ID]});
            
            let form = new FormData();
            form.append('data', 
                        JSON.stringify({
                            fileType: this.selectedFileType,
                            metadata: metadata}));
            for (const file of this.selectedFiles)
                form.append('files', file);

            try {
                const response = await axios.post('/api/' + this.entityType + '/register', form);
                if (response.data.message.length > 0)
                    this.status = this.$t('upload.Error: _message_',
                                          {message: response.data.message});
                else
                    this.status = this.$t('upload.Files uploaded successfully');
            } catch (error) {
                console.error('Error submitting data:', error);
                this.status = this.$t('upload.Failed to upload files');
            } finally {
                this.isSubmitting = false;
            }
            if (this.status)
                alert(this.status);
        }
    },
    computed: {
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
                this.fetchMetadataSpecs(newVal);
                this.selectedFiles = [];
                this.status = '';
            }
        }
    }
};
</script>
