<template>
<div class="form-page object-form-page">
    <PageHeader :eyebrow="$t('navigation.Methods')" :title="$t('upload.Upload Experimental Method')"
                :description="formText('Choose a format, review your files and metadata, then submit.', '选择格式，核对文件和元数据，然后提交。')" />
    <FormFeedback :loading="formLoading" :loadError="loadError" :status="status" :statusKind="statusKind"
                  :errors="errorLinks" :busy="isSubmitting" @retry="retryLoad" @focus-error="focusError" />

    <div class="form-section form-stepSection" v-if="fileTypes.length > 0">
        <div class="form-stepHeader">
            <span class="form-stepIndex">1</span>
            <h2>{{ $t('upload.Select a file type') }}</h2>
        </div>
        <label class="form-field-label" for="file-type">{{ $t('upload.Select a file type') }}</label>
        <select id="file-type" v-model="selectedFileType" :disabled="isSubmitting || fileTypesLoading">
            <option :value="null" disabled>{{ $t('upload.Select a file type') }}</option>
            <option v-for="type in fileTypes" :key="type.name" :value="type.name">
                {{ type.name == 'INPUT' ? $t('upload.(From input)') : type.name }}
            </option>
        </select>
    </div>

    <form v-if="selectedFileType != null" class="form-layout" novalidate @submit.prevent="submit">
        <fieldset class="object-form-fields" :disabled="formBusy || !formReady">
        <div class="form-section form-stepSection" v-if="selectedFileType != 'INPUT'">
            <div class="form-stepHeader">
                <span class="form-stepIndex">2</span>
                <h2>{{ $t('upload.Select the file(s) to upload') }}</h2>
            </div>
            <div id="upload-files" tabindex="-1">
            <FileUploader ref="fileUploader" :key="selectedFileType" :acceptedSuffixes="acceptedSuffixes"
                          :fileSuffixes="defaultSuffixes" 
                          :templates="fileTemplates" 
                          :templateUrlPrefix="templateUrlPrefix" />
            <p v-if="fileError" id="upload-file-error" class="object-form-field-error">{{ fileError }}</p>
            </div>
        </div>
        <div class="form-section form-stepSection">
            <div class="form-stepHeader">
                <span class="form-stepIndex">{{ selectedFileType == 'INPUT' ? 2 : 3 }}</span>
                <h2>{{ $t('upload.Fill the metadata for the selected file(s)') }}</h2>
            </div>
            <MetadataInput ref="metadataInput" :specifications="metadataSpecs"
                :validationErrors="validationErrors"
                :collapseOptional="true"
                @mounted="this.metadataInput = this.$refs.metadataInput"/>
        </div>
        <div class="form-section form-stepSection" v-if="selectedFileType == 'INPUT'">
            <div class="form-stepHeader">
                <span class="form-stepIndex">3</span>
                <h2>{{ $t('method.Operating steps') }}</h2>
            </div>
            <div id="operation-fields" tabindex="-1"><OperationEdit v-model:stepList="operations" :validationError="operationError" /></div>
            <p v-if="operationError" id="operation-field-error" class="object-form-field-error">{{ operationError }}</p>
        </div>
        </fieldset>
        <section class="form-section object-form-submit">
            <h2>{{ formText('Review and submit', '核对并提交') }}</h2>
            <p>{{ formText('Review the selected files and metadata above. Files have not been parsed. Parsing and registration run only when you submit.', '请核对以上所选文件和元数据。文件尚未解析，只有点击提交后才会进行解析和注册。') }}</p>
        </section>
        <div class="buttonGroup">
            <button type="button" @click="this.$router.back()">
                {{ $t('navigation.Back') }}
            </button>
            <button type="submit" :disabled="formBusy || !formReady">
                {{ isSubmitting ? formText('Submitting…', '正在提交…') : $t('upload.Submit') }}
            </button>
        </div>
    </form>
</div>
</template>

<script>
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
    }
}
</script>
