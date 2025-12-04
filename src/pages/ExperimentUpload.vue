<template>
<div>
    <div class="title-component">
        <h2>Upload Experimental Dataset</h2>
    </div>

    <div class="form-section" v-if="fileTypes.length > 0 && !selectedFileType">
        <label for="file-type">Select a file type: </label>
        <select id="file-type" v-model="selectedFileType">
            <option v-for="type in fileTypes" :key="type.name" :value="type.name">{{ type.name }}</option>
        </select>
    </div>

    <div v-if="metadata && selectedFileType">
        <form @submit.prevent="validate">
            <div class="form-section">
                <h3>Select the file(s) to upload: </h3>
                <FileUploader ref="fileUploader" :fileSuffixes="defaultSuffixes" />
            </div>
            <div class="form-section">
                <h3>Fill the metadata for the selected file(s):</h3>
                <MetadataInput ref="metadataInput" :specifications="metadataSpecs" />
            </div>
            <div class="form-section">
                <button class="form-button-submit" type="submit" :disabled="isSubmitting">Submit</button>
            </div>
        </form>
    </div>

    <div v-if="status">{{ status }}</div>
  </div>
</template>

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
            fileTypes: [],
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
                const response = await axios.get('/api/experiment/specs/file');
                this.fileTypes = response.data.fileFormats;
            } catch (error) {
                console.error('Error fetching file types:', error);
            }
        },
        async fetchMetadataSpecs(fileType) {
            if (!fileType) return;

            try {
                const response = await axios.get('/api/experiment/specs/metadata/' + fileType);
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
                const response = await axios.post('/api/experiment/register', form);
    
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
        }
    },
    mounted() {
        this.fetchFileTypes();
    },
    watch: {
        selectedFileType(newVal, oldVal) {
            if (newVal !== oldVal)
            {
                this.fetchMetadataSpecs(newVal);
                this.selectedFiles = [];
                this.status = '';
            }
        }
    }
};
</script>
