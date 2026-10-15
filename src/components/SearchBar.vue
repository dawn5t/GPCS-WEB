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
        allowEmpty: false,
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
            if (this.allowEmpty || this.selectedField && this.searchText.trim())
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
        this.validateInput();
    }
};
</script>

<template>
    <div class="searchBar">
        <div class="searchBar-control">
            <select class="searchBar-dropdown" v-model="selectedField" :aria-label="$i18n.locale === 'zh' ? '检索字段' : 'Search field'" @change="validateInput">
                <option v-for="(fieldName, field) in fields" :value="field"
                        :selected="field == this.$props['defaultField']">
                    {{ $t('searchBar.fields.' + fieldName) }}
                </option>
            </select>

            <input class="searchBar-input" type="text" v-model="searchText"
                :placeholder="searchPlaceholder" :aria-label="searchPlaceholder" @input="validateInput"
                @keydown.enter="performSearch" />
        </div>
        <button class="searchBar-button" :disabled="!this.searchIsValid"
            @click="performSearch">
            {{ $t('searchBar.Search') }}
        </button>
    </div>
</template>
