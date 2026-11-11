<script>
import '/src/assets/FileUploader.css';
import FileSelector from './FileSelector.vue';
import { uploadFileSlots, filesForSlot, flattenFileSlots } from '@/utils/uploadFileSlots.js';

export default {
    data() {
        return {
            filesBySlot: []
        }
    },
    components: {
        FileSelector
    },
    methods: {
        selectFile(index) {
            this.$refs.fileSelector[0].openFileDialog();
        },
        onFileChange(event, index) {
            this.filesBySlot[index] = filesForSlot(event.target.files, this.slots[index]);
        },
        onFileSelectorChange(index) {
            this.filesBySlot[index] = filesForSlot(this.$refs.fileSelector[0].files, this.slots[index], true);
        },
        isMultiple(index) {
            return this.multipleFiles && index === this.slots.length - 1;
        }
    },
    computed: {
        slots() { return uploadFileSlots({ acceptedSuffixes: this.acceptedSuffixes, defaultSuffixes: this.fileSuffixes }); },
        files() { return flattenFileSlots(this.filesBySlot); },
        templateUrl() {
            var _this = this;
            return function(filename) {
                return _this.$props.templateUrlPrefix + filename;
            }
        }
    },
    props: {
        templates: Array,
        templateUrlPrefix: String,
        fileSuffixes: Array,
        acceptedSuffixes: Array,
        multipleFiles: Boolean
    }
}
</script>

<template>
    <div class="form-fileGroup">
        <div class="form-file-item" v-for="(suffixes, index) in slots" :key="index">
            <div v-if="isMultiple(index)" class="form-fileCard">
                <div class="form-fileCardHeader">
                    <div>
                        <p class="form-field-label">{{ $t('fileUploader.Upload _suffix_ files', {suffix: suffixes.join(', ')}) }}</p>
                    </div>
                    <button class="form-file-add" @click.prevent="selectFile(index)">
                        {{ $t('fileUploader.Add files') }}
                    </button>
                </div>
                <FileSelector ref="fileSelector" :suffix="suffixes.join(',')"
                    @changed="onFileSelectorChange(index)"/>
            </div>
            <div v-else class="form-fileCard">
                <label class="form-field-label" :for="'type-' + index">
                    {{ $t('fileUploader.Upload a _suffix_ file', {suffix: suffixes.join(', ')}) }}
                </label>
                <div class="form-fileControl">
                    <input :id="'type-' + index" class="form-fileControl-input" type="file"
                        :accept="suffixes.join(',')" :aria-describedby="'file-status-' + index"
                        :title="$t('fileUploader.Choose file')" @change="onFileChange($event, index)" />
                    <span class="form-fileControl-button" aria-hidden="true">{{ $t('fileUploader.Choose file') }}</span>
                    <span :id="'file-status-' + index" class="form-fileControl-name" role="status">
                        {{ filesBySlot[index]?.[0]?.name || $t('fileUploader.No file selected') }}
                    </span>
                </div>
            </div>
        </div>
        <div v-if="templates && templates.length > 0" class="form-templatePanel">
            <p class="form-field-label">{{ $t('fileUploader.Available template files') }}</p>
            <ul class="form-templateList">
                <li v-for="template in templates" :key="template.fileName">
                    <a :href="templateUrl(template.fileName)" target="_blank">{{ template.fileName }}</a>
                    <span>: </span>
                    <span>{{ template.description }}</span>
                </li>
            </ul>
        </div>
    </div>
</template>
