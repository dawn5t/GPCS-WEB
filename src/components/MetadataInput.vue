<script>
import EditableList from './EditableList.vue';
import '/src/assets/MetadataInput.css';

export default {
    components: {
        EditableList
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
    props: {
        specifications: Array
    }
}
</script>

<template>
    <div class="form-metadata-item" v-for="entry in specifications" :key="entry.ID">
        <label :for="'meta-' + entry.ID">{{ inputLabel(entry.name) }}: </label>
        <input v-if="entry.type == 'int' || entry.type == 'float' || entry.type == 'str'" 
               v-model="values[entry.ID]" :id="'meta-' + entry.ID"
               :type="entry.type === 'int' ? 'number' : 'text'"
               :placeholder="entry.default"
               :required="entry.mandatory" />
       <input v-else-if="entry.type == 'bool'" 
              v-model="values[entry.ID]" :id="'meta-' + entry.ID"
              type="checkbox" />
       <EditableList v-else-if="entry.type == 'list'" 
              v-model="values[entry.ID]" :id="'meta-' + entry.ID" />
    </div>
</template>
