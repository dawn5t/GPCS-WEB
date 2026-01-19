<script>
import axios from 'axios';
import MetadataInput from '/src/components/MetadataInput.vue';
import FileUploader from '/src/components/FileUploader.vue';

export default {
    components: {
        MetadataInput, 
        FileUploader
    },
    data() {
        return {
            entityType: '',
            fileTypes: [],
            fileTemplates: [],
            metadataSpecs: [],
            selectedFileType: null,
            metadata: {},
            selectedFiles: [],
            isSubmitting: false,
            status: ''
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
            if (!fileType) return;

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
                    alert('Missing mandatory field: ' + entry.name);
                    return;
                }
            }
            
            this.selectedFiles = this.$refs.fileUploader.files;
            if (this.selectedFiles.length === 0)
            {
                alert('Please select at least one file to upload.');
                return;
            }
    
            this.submit();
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
    
                this.status = 'Files uploaded successfully!';
            } catch (error) {
                console.error('Error submitting data:', error);
                this.status = 'Failed to upload files.';
            } finally {
                this.isSubmitting = false;
            }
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
