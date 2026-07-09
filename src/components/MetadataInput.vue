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
        validationErrors: Object,
        collapseOptional: Boolean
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
        },
        primarySpecifications() {
            if (!this.collapseOptional)
                return this.specifications || [];
            return (this.specifications || []).filter(entry => entry.mandatory);
        },
        optionalSpecifications() {
            if (!this.collapseOptional)
                return [];
            return (this.specifications || []).filter(entry => !entry.mandatory);
        }
    },
    methods: {
        isLongTextEntry(entry) {
            if (entry.type != 'str')
                return false;
            const value = this.values[entry.ID] ?? entry.default ?? '';
            return String(value).length > 120;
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
        <div class="form-metadata-item" v-for="entry in primarySpecifications" :key="entry.ID"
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
            <textarea v-else-if="isLongTextEntry(entry)"
                v-model="values[entry.ID]" :id="'meta-' + entry.ID"
                class="metadata-longText"
                :placeholder="entry.default"
                :required="entry.mandatory"
                spellcheck="false" />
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
    <details v-if="collapseOptional && optionalSpecifications.length > 0" class="metadata-optionalGroup">
        <summary>
            <span>{{ $t('upload.Optional metadata') }}</span>
            <span>{{ $t('upload.Optional metadata description') }}</span>
        </summary>
        <div class="metadata-grid">
            <div class="form-metadata-item" v-for="entry in optionalSpecifications" :key="entry.ID"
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
                <textarea v-else-if="isLongTextEntry(entry)"
                    v-model="values[entry.ID]" :id="'meta-' + entry.ID"
                    class="metadata-longText"
                    :placeholder="entry.default"
                    :required="entry.mandatory"
                    spellcheck="false" />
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
    </details>
</template>
