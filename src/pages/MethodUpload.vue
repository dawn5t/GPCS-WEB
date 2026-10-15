<template>
<div class="form-page">
    <section class="form-headerCard">
        <div>
            <p class="form-eyebrow">{{ $t('navigation.Methods') }}</p>
            <h2>{{ $t('upload.Upload Experimental Method') }}</h2>
        </div>
        <p class="form-summary">{{ $t('upload.Form summary') }}</p>
    </section>

    <div class="form-section form-stepSection" v-if="fileTypes.length > 0">
        <div class="form-stepHeader">
            <span class="form-stepIndex">1</span>
            <h3>{{ $t('upload.Select a file type') }}</h3>
        </div>
        <label class="form-field-label" for="file-type">{{ $t('upload.Select a file type') }}</label>
        <select id="file-type" v-model="selectedFileType">
            <option :value="null" disabled>{{ $t('upload.Select a file type') }}</option>
            <option v-for="type in fileTypes" :key="type.name" :value="type.name">
                {{ type.name == 'INPUT' ? $t('upload.(From input)') : type.name }}
            </option>
        </select>
    </div>

    <form v-if="selectedFileType != null" class="form-layout" @submit.prevent="validateMethod">
        <div class="form-section form-stepSection" v-if="selectedFileType != 'INPUT'">
            <div class="form-stepHeader">
                <span class="form-stepIndex">2</span>
                <h3>{{ $t('upload.Select the file(s) to upload') }}</h3>
            </div>
            <FileUploader ref="fileUploader" :key="selectedFileType" :acceptedSuffixes="acceptedSuffixes"
                          :fileSuffixes="defaultSuffixes" 
                          :templates="fileTemplates" 
                          :templateUrlPrefix="templateUrlPrefix" />
        </div>
        <div class="form-section form-stepSection">
            <div class="form-stepHeader">
                <span class="form-stepIndex">{{ selectedFileType == 'INPUT' ? 2 : 3 }}</span>
                <h3>{{ $t('upload.Fill the metadata for the selected file(s)') }}</h3>
            </div>
            <MetadataInput ref="metadataInput" :specifications="metadataSpecs"
                :validationErrors="validationErrors"
                :collapseOptional="true"
                @mounted="this.metadataInput = this.$refs.metadataInput"/>
        </div>
        <div class="form-section form-stepSection" v-if="selectedFileType == 'INPUT'">
            <div class="form-stepHeader">
                <span class="form-stepIndex">3</span>
                <h3>{{ $t('method.Operating steps') }}</h3>
            </div>
            <OperationEdit v-model:stepList="operations" />
        </div>
        <div v-if="status" class="form-status" :class="'form-status-' + statusKind">
            {{ status }}
        </div>
        <div class="buttonGroup">
            <button type="button" @click="this.$router.back()">
                << {{ $t('navigation.Back') }}
            </button>
            <button type="submit" :disabled="isSubmitting">
                {{ $t('upload.Submit') }}
            </button>
        </div>
    </form>
</div>
</template>

<script>
import axios from 'axios';
import BaseFileUpload from './BaseFileUpload.vue';
import MetadataInput from '@/components/MetadataInput.vue';
import OperationEdit from '@/components/OperationEdit.vue';

export default {
    extends: BaseFileUpload,
    components: {
        MetadataInput,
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
                this.validate();
        },
        async submitMethod() {
            if (!this.validateMetadata())
                return;
            this.isSubmitting = true;
            
            let metadata = [];
            for (const ID in this.metadataInput.values)
                metadata.push({ID: ID, value: this.metadataInput.values[ID]});
            
            let form = new FormData();
            form.append('data', 
                        JSON.stringify({
                            fileType: this.selectedFileType,
                            metadata: metadata, 
                            operations: this.operations
            }));
            try {
                await axios.post('/api/method/register', form);
                this.setStatus(this.$t('upload.Item uploaded successfully'),
                               'success');
            } catch (error) {
                console.error('Error submitting data:', error);
                this.setStatus(this.$t('upload.Failed to upload the item'),
                               'error');
            } finally {
                this.isSubmitting = false;
            }
        }
    }
}
</script>
