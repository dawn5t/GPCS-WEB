<script>
import EditableList from './EditableList.vue';
import '/src/assets/MetadataInput.css';

export default {
    components: {
        EditableList
    },
    props: {
        specifications: Array,
        enumerations: Object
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
        }
    },
    emits: ['mounted'],
    mounted() {
        this.$emit('mounted');
    }
}
</script>

<template>
    <div class="form-metadata-item" v-for="entry in specifications" :key="entry.ID">
        <label :for="'meta-' + entry.ID">{{ inputLabel(entry.name) }}: </label>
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
       <input v-else-if="entry.type == 'bool'" 
              v-model="values[entry.ID]" :id="'meta-' + entry.ID"
              type="checkbox" />
       <EditableList v-else-if="entry.type == 'list'" 
              v-model="values[entry.ID]" :id="'meta-' + entry.ID" />
    </div>
</template>
