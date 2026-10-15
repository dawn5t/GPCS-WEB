<script>
import EditableList from './EditableList.vue';
export default {
    components: { EditableList },
    props: { entry: Object, modelValue: null, options: Array, error: String },
    emits: ['update:modelValue'],
    methods: {
        syncListAccessibility() {
            if (this.entry.type !== 'list') return;
            const input = this.$el?.querySelector('input');
            if (!input) return;
            input.setAttribute('aria-labelledby', this.fieldID + '-label');
            input.setAttribute('aria-invalid', String(Boolean(this.error)));
            if (this.error) input.setAttribute('aria-describedby', this.fieldID + '-error');
            else input.removeAttribute('aria-describedby');
        }
    },
    mounted() { this.syncListAccessibility(); },
    updated() { this.syncListAccessibility(); },
    computed: {
        fieldID() { return 'meta-' + this.entry.ID; },
        longText() { return this.entry.type === 'str' && String(this.entry.default ?? '').length > 120; },
        inputValue: { get() { return this.modelValue; }, set(value) { this.$emit('update:modelValue', value); } },
        unknownOption() { return this.options && this.modelValue != null && !this.options.some(option => option.value === this.modelValue); }
    }
};
</script>
<template>
    <div class="form-metadata-item" :class="{ 'form-metadata-item-invalid': error }">
        <label class="form-field-label" :id="fieldID + '-label'" :for="fieldID">
            {{ entry.name }} <span v-if="entry.mandatory" class="form-requiredMark" aria-hidden="true">*</span>
        </label>
        <select v-if="options" v-model="inputValue" :id="fieldID" :required="entry.mandatory"
                :aria-invalid="Boolean(error)" :aria-describedby="error ? fieldID + '-error' : undefined">
            <option v-if="modelValue == null" :value="null" disabled>—</option>
            <option v-if="unknownOption" :value="modelValue">{{ modelValue }}</option>
            <option v-for="option in options" :key="option.value" :value="option.value">{{ $t(option.nameString) }}</option>
        </select>
        <textarea v-else-if="longText" v-model="inputValue" :id="fieldID" class="metadata-longText" spellcheck="false"
                  :required="entry.mandatory" :aria-invalid="Boolean(error)" :aria-describedby="error ? fieldID + '-error' : undefined" />
        <input v-else-if="['int', 'float', 'str'].includes(entry.type)" v-model="inputValue" :id="fieldID"
               type="text" :inputmode="entry.type === 'int' ? 'numeric' : entry.type === 'float' ? 'decimal' : undefined"
               :required="entry.mandatory" :aria-invalid="Boolean(error)" :aria-describedby="error ? fieldID + '-error' : undefined" />
        <label v-else-if="entry.type === 'bool'" class="form-checkboxField">
            <input v-model="inputValue" :id="fieldID" type="checkbox" :aria-invalid="Boolean(error)" :aria-describedby="error ? fieldID + '-error' : undefined" />
            {{ $t('upload.Boolean field enabled') }}
        </label>
        <div v-else-if="entry.type === 'list'" :id="fieldID" tabindex="-1" role="group" :aria-labelledby="fieldID + '-label'"
             :aria-invalid="Boolean(error)" :aria-describedby="error ? fieldID + '-error' : undefined">
            <EditableList v-model="inputValue" />
        </div>
        <p v-if="error" :id="fieldID + '-error'" class="object-form-field-error">{{ error }}</p>
    </div>
</template>
