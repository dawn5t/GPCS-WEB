<script>
import '../assets/SearchBar.css';

export default {
    data() {
        return {
            selectedField: '',
            searchText: '',
            searchIsValid: false
        };
    },
    emits: ['submit'],
    props: {
        searchType: '',
        defaultField: '',
        fields: {}
    }, 
    computed: {
        searchPlaceholder() {
            return this.$t('searchBar.Search _entity_', 
                           {entity: this.$t('searchBar.entityType.' + 
                                            this.$props['searchType'])});
        }
    },
    methods: {
        validateInput() {
            if (this.selectedField && this.searchText.trim())
                this.searchIsValid = true;
            else
                this.searchIsValid = false;
        },
        performSearch() {
            if (this.searchIsValid)
                this.$emit('submit');
        }
    },
    created() {
        this.selectedField = this.$props['defaultField'];
    }
};
</script>

<template>
    <div class="searchBar">
        <select class="searchBar-dropdown" v-model="selectedField">
            <option v-for="(fieldName, field) in fields" :value="field" 
                    :selected="field == this.$props['defaultField']">
                {{ $t('searchBar.fields.' + fieldName) }}
            </option>
        </select>

        <input class="searchBar-input" type="text" :placeholder="searchPlaceholder" 
               v-model="searchText" @input="validateInput" @keydown.enter="performSearch" />
        <button class="searchBar-button" :disabled="!this.searchIsValid" @click="performSearch">
            {{ $t('searchBar.Search') }}
        </button>
    </div>
</template>
