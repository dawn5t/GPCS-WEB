<script>
import '../assets/AdvancedSearchBar.css';

export default {
    props: {
        fieldCustomizable: false,
        fieldNamePlaceholder: '',
        fields: {}
    },
    data() {
        return {
            searchCriteria: [{name: '', operator: '=', value: ''}]
        };
    },
    emits: [
        'submit'
    ],
    methods: {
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
    }
};
</script>

<template>
<div class="advancedSearch">
    <div class="criteria-row" v-for="(criterion, index) in searchCriteria" 
        :key="index">
        <span v-if="searchCriteria.length > 1" class="criteria-junction">
            <span v-if="index > 0">{{ $t('searchBar.and') }}</span>
        </span>
        <input v-if="fieldCustomizable" type="text" v-model="criterion.name" 
            class="criteria-field criteria-field-input" 
            :placeholder="fieldNamePlaceholder" />
        <select v-else v-model="criterion.name" class="criteria-field">
            <option value="">{{ fieldNamePlaceholder }}</option>
            <option v-for="(displayedName, name) in fields" :value="name">
                {{ displayedName }}
            </option>
        </select>
        
        <select v-model="criterion.operator" class="criteria-operator" 
                :disabled="!criterion.name">
            <option value="=">
                {{ $t('searchBar.operator.equals to') }}
            </option>
            <option value="<">
                {{ $t('searchBar.operator.less than') }}
            </option>
            <option value=">">
                {{ $t('searchBar.operator.greater than') }}
            </option>
            <option value="<=">
                {{ $t('searchBar.operator.less than or equals to') }}
            </option>
            <option value=">=">
                {{ $t('searchBar.operator.greater than or equals to') }}
            </option>
        </select>
        
        <input v-model="criterion.value" class="criteria-value" 
            type="text" :placeholder="$t('searchBar.Value')"
            @keypress.enter="$emit('submit')" />
        
        <button class="button-criteria button-criteria-remove" 
            v-if="searchCriteria.length > 1" 
            @click="removeCriteria(index)">✕</button>
        
        <button class="button-criteria button-criteria-add" 
            @click="addCriteria(index)">+</button>
    </div>
</div>
</template>
