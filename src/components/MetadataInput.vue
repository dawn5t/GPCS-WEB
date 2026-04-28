<script>
import EditableList from './EditableList.vue';
import '/src/assets/MetadataInput.css';

export default {
    components: {
        EditableList
    },
    props: {
        specifications: Array,
        enumerations: Object,
        validationErrors: Object
    },
    data() {
        return {
            values: {}
        }
    },
    computed: {
        inputLabel() {
            return function(entryName) {
                return entryName[0].toUpperCase() + entryName.slice(1);
            }
        },
        fieldDescription() {
            return function(entry) {
                if (entry.default !== null && entry.default !== undefined && entry.default !== '')
                    return 'Default: ' + entry.default;
                return '';
            }
        }
    },
    emits: ['mounted'],
    mounted() {
        this.$emit('mounted');
    }
}
</script>

<template>
    <div class="metadata-grid">
        <div class="form-metadata-item" v-for="entry in specifications" :key="entry.ID"
             :class="{ 'form-metadata-item-invalid': validationErrors && validationErrors[entry.ID] }">
            <label class="form-field-label" :for="'meta-' + entry.ID">
                <span>{{ inputLabel(entry.name) }}</span>
                <span v-if="entry.mandatory" class="form-requiredMark">*</span>
            </label>
            <p v-if="fieldDescription(entry)" class="form-field-description">
                {{ fieldDescription(entry) }}
            </p>
            <select v-if="enumerations && entry.ID in enumerations" 
                v-model="values[entry.ID]" :id="'meta-' + entry.ID">
                <option v-for="option of enumerations[entry.ID]" :value="option.value">
                    {{ $t(option.nameString) }}
                </option>
            </select>
            <input v-else-if="entry.type == 'int' || entry.type == 'float' || entry.type == 'str'" 
                   v-model="values[entry.ID]" :id="'meta-' + entry.ID"
                   :type="entry.type == 'int' ? 'number' : 'text'"
                   :placeholder="entry.default"
                   :required="entry.mandatory" />
            <label v-else-if="entry.type == 'bool'" class="form-checkboxField" :for="'meta-' + entry.ID">
                <input v-model="values[entry.ID]" :id="'meta-' + entry.ID"
                    type="checkbox" />
                <span>{{ $t('upload.Boolean field enabled') }}</span>
            </label>
            <EditableList v-else-if="entry.type == 'list'" 
                v-model="values[entry.ID]" :id="'meta-' + entry.ID" />
        </div>
    </div>
</template>
