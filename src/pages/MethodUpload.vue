<template>
<div>
    <div class="title-component">
        <h2>{{ $t('upload.Upload Experimental Method') }}</h2>
    </div>

    <div class="form-section" v-if="fileTypes.length > 0 && !selectedFileType">
        <label for="file-type">{{ $t('upload.Select a file type') }}: </label>
        <select id="file-type" v-model="selectedFileType">
            <option v-for="type in fileTypes" :key="type.name" :value="type.name">
                {{ type.name == 'INPUT' ? $t('upload.(From input)') : type.name }}
            </option>
        </select>
    </div>

    <div v-if="metadata && selectedFileType != null">
        <form @submit.prevent="validateMethod">
            <div class="form-section" v-if="selectedFileType != 'INPUT'">
                <h3>{{ $t('upload.Select the file(s) to upload') }}: </h3>
                <FileUploader ref="fileUploader" 
                              :fileSuffixes="defaultSuffixes" 
                              :templates="fileTemplates" 
                              :templateUrlPrefix="templateUrlPrefix" />
            </div>
            <div class="form-section">
                <h3>{{ $t('upload.Fill the metadata for the selected file(s)') }}:</h3>
                <MetadataInput ref="metadataInput" :specifications="metadataSpecs" />
            </div>
            <div class="form-section" v-if="selectedFileType == 'INPUT'">
                <h3>{{ $t('method.Operating steps') }}:</h3>
                <OperationEdit ref="operationEdit" :stepList="operations" 
                    @changed="onOperationChanged" />
            </div>
            <div class="form-section">
                <button class="form-button-submit" type="submit" :disabled="isSubmitting">
                    {{ $t('upload.Submit' ) }}
                </button>
            </div>
        </form>
    </div>

    <div v-if="status">{{ status }}</div>
  </div>
</template>

<script>
import axios from 'axios';
import BaseFileUpload from './BaseFileUpload.vue';
import OperationEdit from '/src/components/OperationEdit.vue';

export default {
    extends: BaseFileUpload,
    components: {
        OperationEdit
    },
    data() {
        return {
            entityType: 'method',
            operations: []
        }
    },
    methods: {
        async validateMethod() {
            if (this.selectedFileType == 'INPUT')
            {
                if (this.validateMetadata())
                    await this.submitMethod();
            }
            else
                await this.validate();
        },
        async submitMethod() {
            this.isSubmitting = true;
            
            let metadata = [];
            for (const ID in this.metadata)
                metadata.push({ID: ID, value: this.metadata[ID]});
            
            let form = new FormData();
            form.append('data', 
                        JSON.stringify({
                            fileType: this.selectedFileType,
                            metadata: metadata, 
                            operations: this.operations
            }));
            try {
                const response = await axios.post('/api/method/register', form);
                this.status = this.$t('upload.Item uploaded successfully');
            } catch (error) {
                console.error('Error submitting data:', error);
                this.status = this.$t('upload.Failed to upload the item');
            } finally {
                this.isSubmitting = false;
            }
            if (this.status)
                alert(this.status);
        },
        onOperationChanged() {
            this.operations = this.$refs.operationEdit.stepList;
        }
    }
}
</script>
