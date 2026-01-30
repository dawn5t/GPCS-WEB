<script>
import '/src/assets/FileUploader.css';
import FileSelector from './FileSelector.vue';

export default {
    data() {
        return {
            files: []
        }
    },
    components: {
        FileSelector
    },
    methods: {
        selectFile(index) {
            this.$refs.fileSelector[index].openFileDialog();
        },
        onFileChange(event) {
            this.files = [];
            for (const file of event.target.files)
            {
                let validSuffix = false;
                for (const suffix of this.fileSuffixes)
                {
                    if (file.name.endsWith(suffix))
                    {
                        validSuffix = true;
                        break;
                    }
                }
                if (validSuffix)
                    this.files.push(file);
            }
        },
        onFileSelectorChange(index) {
            this.files = this.$refs.fileSelector[index].files;
        }
    },
    computed: {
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
        multipleFiles: Boolean
    }
}
</script>

<template>
    <div class="form-file-item" v-for="(suffix, index) in fileSuffixes" :key="index">
        <div v-if="multipleFiles">
            <div>
                <span>{{ $t('fileUploader.Upload _suffix_ files', {suffix: suffix}) }}:</span>
                <span>
                    <button class="form-file-add" @click.prevent="selectFile(index)">
                        {{ $t('fileUploader.Add files') }}
                    </button>
                </span>
            </div>
            <FileSelector ref="fileSelector" :suffix="suffix" 
                @changed="onFileSelectorChange(index)"/>
        </div>
        <div v-else>
            <label :for="'type-' + suffix">{{ $t('fileUploader.Upload a _suffix_ file', {suffix: suffix}) }}: </label>
            <input :id="'type-' + suffix" type="file" :accept="suffix" 
                @change="onFileChange" />
        </div>
        <div v-if="templates">
            <span>{{ $t('fileUploader.Available template files') }}:</span>
            <ul>
                <li v-for="template in templates">
                    <a :href="templateUrl(template.fileName)" target="_blank">{{ template.fileName }}</a>
                    <span>: </span>
                    <span>{{ template.description }}</span>
                </li>
            </ul>
        </div>
    </div>
</template>
