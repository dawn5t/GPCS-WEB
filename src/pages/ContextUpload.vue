<template>
<div class="form-page">
    <section class="form-headerCard">
        <div>
            <p class="form-eyebrow">{{ $t('navigation.Contexts') }}</p>
            <h2>{{ $t('upload.Upload Genetic Context') }}</h2>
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
            <option v-for="type in fileTypes" :key="type.name" :value="type.name">{{ type.name }}</option>
        </select>
    </div>

    <form v-if="selectedFileType" class="form-layout" @submit.prevent="validate">
        <div class="form-section form-stepSection">
            <div class="form-stepHeader">
                <span class="form-stepIndex">2</span>
                <h3>{{ $t('upload.Select the file(s) to upload') }}</h3>
            </div>
            <FileUploader ref="fileUploader" :key="selectedFileType" :acceptedSuffixes="acceptedSuffixes"
                :fileSuffixes="defaultSuffixes" 
                :multipleFiles="includeMultipleFiles" 
                :templates="fileTemplates" 
                :templateUrlPrefix="templateUrlPrefix" />
        </div>
        <div class="form-section form-stepSection">
            <div class="form-stepHeader">
                <span class="form-stepIndex">3</span>
                <h3>{{ $t('upload.Fill the metadata for the selected file(s)') }}</h3>
            </div>
            <MetadataInput ref="metadataInput" :specifications="metadataSpecs" 
                :enumerations="metadataEnumerations"
                :validationErrors="validationErrors"
                :collapseOptional="true"
                @mounted="this.metadataInput = this.$refs.metadataInput" />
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
import BaseUpload from './BaseFileUpload.vue';
import MetadataInput from '@/components/MetadataInput.vue';

export default {
    extends: BaseUpload,
    components: {
        MetadataInput
    },
    data() {
        return {
            entityType: 'context',
            metadataEnumerations: {
                3: [// Context type
                    {
                        nameString: 'context.types.replication',
                        value: 'replication'
                    },
                    {
                        nameString: 'context.types.transcription',
                        value: 'transcription'
                    },
                    {
                        nameString: 'context.types.tranlsation',
                        value: 'tranlsation'
                    },
                    {
                        nameString: 'context.types.other',
                        value: 'other'
                    }
                ]
            }
        }
    }
}
</script>
