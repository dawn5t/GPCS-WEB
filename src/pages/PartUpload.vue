<template>
<div class="form-page">
    <section class="form-headerCard">
        <div>
            <p class="form-eyebrow">{{ $t('navigation.Parts') }}</p>
            <h2>{{ $t('upload.Upload Genetic Part') }}</h2>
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

    <form v-if="selectedFileType" class="form-layout" @submit.prevent="validatePart">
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
            entityType: 'part',
            metadataEnumerations: {
                3: [// Part functionality
                    {
                        nameString: 'part.functionalities.Promoter',
                        value: 'promoter'
                    },
                    {
                        nameString: 'part.functionalities.Ribosome binding site',
                        value: 'RBS'
                    },
                    {
                        nameString: 'part.functionalities.Coding sequence',
                        value: 'CDS'
                    },
                    {
                        nameString: 'part.functionalities.Terminator',
                        value: 'terminator'
                    }
                ]
            }
        }
    },
    methods: {
        async validatePart() {
            if (this.selectedFileType == 'INPUT')
            {
                if (this.validateMetadata())
                    await this.submit();
            }
            else
                this.validate();
        }
    }
}
</script>
