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
    props: {
        fileSuffixes: Array
    }
}
</script>

<template>
    <div class="form-file-item" v-for="(suffix, index) in fileSuffixes" :key="index">
        <label :for="'type-' + suffix">Select a "{{ suffix }}" file: </label>
        <input :id="'type-' + suffix" type="file" :accept="suffix" 
               @change="onFileChange" />
    </div>
</template>
