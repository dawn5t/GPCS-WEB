<script>
import '/src/assets/FileUploader.css';

export default {
    data() {
        return {
            files: []
        }
    },
    methods: {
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
        fileSuffixes: Array
    }
}
</script>

<template>
    <div class="form-file-item" v-for="(suffix, index) in fileSuffixes" :key="index">
        <label :for="'type-' + suffix">{{ $t('fileUploader.Upload a _suffix_ file', {suffix: suffix}) }}: </label>
        <input :id="'type-' + suffix" type="file" :accept="suffix" 
               @change="onFileChange" />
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
