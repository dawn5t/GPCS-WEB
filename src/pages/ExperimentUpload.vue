<template>
<div>
    <div class="title-component">
        <h2>{{ $t('upload.Upload Experimental Dataset') }}</h2>
    </div>

    <div class="form-section" v-if="fileTypes.length > 0 && !selectedFileType">
        <label for="file-type">{{ $t('upload.Select a file type') }}: </label>
        <select id="file-type" v-model="selectedFileType">
            <option v-for="type in fileTypes" :key="type.name" :value="type.name">{{ type.name }}</option>
        </select>
    </div>

    <div v-if="selectedFileType">
        <form @submit.prevent="validate">
            <div class="form-section">
                <h3>{{ $t('upload.Select the file(s) to upload') }}: </h3>
                <FileUploader ref="fileUploader" 
                              :fileSuffixes="defaultSuffixes" 
                              :templates="fileTemplates" 
                              :templateUrlPrefix="templateUrlPrefix" />
            </div>
            <div class="form-section">
                <h3>{{ $t('upload.Fill the metadata for the selected file(s)') }}:</h3>
                <MetadataInput ref="metadataInput" :specifications="metadataSpecs" 
                    @mounted="this.metadataInput = this.$refs.metadataInput" />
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

    <div v-if="status">{{ status }}</div>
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
            entityType: 'experiment'
        }
    }
}
</script>
