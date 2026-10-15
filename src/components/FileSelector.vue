<template>
<div class="fileSelector">
    <input type="file" ref="fileInput" multiple style="display: none;"
        :accept="suffix" @change="inputFileChanged" />
    <div v-if="files.length==0" class="fileSelector-empty">
        {{ $t('fileSelector.No file selected') }}
    </div>
    <ol v-if="files.length > 0" class="fileSelector-list">
        <li v-for="(file, index) in files" :key="index" class="file-entry">
            <span class="fileSelector-name">{{ file.name }}</span>
            <button class="fileSelector-button-remove" 
                @click.prevent="removeFile(index)">
                {{ $t('fileSelector.Remove') }}
            </button>
        </li>
    </ol>
</div>
</template>

<script>
import "/src/assets/FileSelector.css";

export default {
    props: {
        suffix: String
    },
    data() {
        return {
            files: []
        };
    },
    emits: ['changed'],
    methods: {
        openFileDialog() {
            this.$refs.fileInput.click();
        },
        inputFileChanged(event) {
            const suffixes = (this.suffix || '').split(',').map(value => value.trim().toLowerCase());
            for (let file of event.target.files) {
                if (suffixes.some(suffix => file.name.toLowerCase().endsWith(suffix)))
                    this.files.push(file);
            }
            event.target.value = '';
            this.$emit('changed');
        },
        removeFile(index) {
            this.files.splice(index, 1);
            this.$emit('changed');
        }
    },
};
</script>
