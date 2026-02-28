<script>
import '../assets/AdvancedSearchBar.css';

export default {
    data() {
        return {
            entities: ['context', 'part', 'experiment', 'method'],
            selectedEntity: 'context',
            searchCriteria: [{name: '', operator: '=', value: ''}]
        };
    },
    emits: [
        'entityChanged', 
        'submit'
    ],
    methods: {
        getFieldsByEntity(entityType) {
            const fieldMapping = {
                context: {
                    ID: 'ID', name: 'Name', type: 'Type', host: 'Host'
                },
                part: {
                    ID: 'ID', name: 'Name', functionality: 'Type', 
                    sequence: 'Sequence'
                },
                experiment: {
                    ID: 'ID', name: 'Name', date: 'Date', author: 'Author', 
                    contextID: 'Context ID', partID: 'Part ID'
                },
                method: {
                    ID: 'ID', name: 'Name', date: 'Date', author: 'Author'
                }
            };
            return fieldMapping[entityType] || {};
        },
        addCriteria(index = -1) {
            const newCriteria = {name: '', operator: '=', value: ''};
            this.searchCriteria.splice(index + 1, 0, newCriteria);
        },
        removeCriteria(index) {
            if (this.searchCriteria.length > 1)
                this.searchCriteria.splice(index, 1);
        },
        buildFilter() {
            const criteria = this.searchCriteria
                .filter(criterion => criterion.name && criterion.value)
                .map(criterion => 
                     criterion.name + criterion.operator + criterion.value);
            return criteria.join(',');
        }
    },
    mounted() {
        this.$emit('entityChanged');
    }
};
</script>

<template>
<div class="advancedSearch">
    <div class="search-action">
        <span>{{ $t('searchBar.Search items that satisfy all following criteria in') }}</span>
        <span>
            <select class="search-entity-select" v-model="selectedEntity"
                @change="$emit('entityChanged')">
                <option v-for="entity in entities" :value="entity">
                    {{ $t('searchBar.entityType.' + entity) }}
                </option>
            </select>
        </span>
        <span>
            <button class="button-search" @click="$emit('submit')">
                {{ $t('searchBar.Search') }}
            </button>
        </span>
    </div>
    
    <div>
        <div class="criteria-row" v-for="(criterion, index) in searchCriteria" 
            :key="index">
            <select v-model="criterion.name" class="criteria-field">
                <option value="">{{ $t('searchBar.Select a field') }}</option>
                <option v-for="(field, fieldName) in getFieldsByEntity(selectedEntity)" 
                        :value="fieldName">
                    {{ $t('searchBar.fields.' + field) }}
                </option>
            </select>
            
            <select v-model="criterion.operator" class="criteria-operator" 
                    :disabled="!criterion.name">
                <option value="=">{{ $t('searchBar.operator.equals to') }}</option>
                <option value="@">{{ $t('searchBar.operator.contains') }}</option>
                <option value="#">{{ $t('searchBar.operator.contains (case insensitive)') }}</option>
            </select>
            
            <input v-model="criterion.value" class="criteria-value" 
                    type="text" :placeholder="$t('searchBar.Value')">
            
            <button class="button-criteria button-criteria-remove" 
                v-if="searchCriteria.length > 1" 
                @click="removeCriteria(index)">✕</button>
            
            <button class="button-criteria button-criteria-add" 
                @click="addCriteria(index)">+</button>
        </div>
    </div>
</div>
</template>
