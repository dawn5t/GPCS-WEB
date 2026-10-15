<template>
<div class="comboSearch-component">
    <div v-show="!selecting" class="comboSearch-inputMask">
        <input class="comboSearch-inputText" type="text" readonly 
            :id="inputId + '-mask'" :value="displayedText" @focus="showDropdown" :aria-label="label || placeholder"
            :required="required" :aria-invalid="invalid" :aria-describedby="errorId" />
        <button v-show="displayedText" type="button" class="comboSearch-input-clear" :aria-label="$i18n.locale === 'zh' ? '清除选择' : 'Clear selection'"
            @click="inputCleared">×</button>
    </div>
    <input v-show="selecting" class="comboSearch-input" type="text" ref="input" 
        v-model="searchText" :id="inputId" :placeholder="placeholder" :aria-label="label || placeholder"
        :aria-invalid="invalid" :aria-describedby="errorId"
        @input="inputChanged" @focus="showDropdown" @blur="hideDropdown" 
        @keydown.enter.prevent="selectOption" />
    <div v-if="selecting" class="comboSearch-dropdown" @click="hideDropdown">
        <div v-if="loading" class="comboSearch-loading">
            {{ $t('comboSearch.Loading') }}
        </div>
        <div v-else-if="noResult" class="comboSearch-noResult">
            {{ $t('comboSearch.No result found for _searchText_', 
                  {searchText: searchText}) }}
        </div>
        <div v-else class="comboSearch-list">
            <div v-for="item in filteredItems" class="comboSearch-list-item"
                :key="item.Value || item.ID" @click="selectItem(item)"
                @mouseenter="currentHoverIndex = getIndex(item.Value||item.ID)">
                {{ displayedItem(item) }}
            </div>
        </div>
    </div>
</div>
</template>

<script>
import axios from 'axios';
import '../assets/ComboSearch.css';
import { collectPartPages } from '@/utils/partSearch.js';

export default {
    props: {
        inputId: String,
        label: String,
        invalid: Boolean,
        errorId: String,
        clearSelectionOnInput: Boolean,
        modelValue: [Number, String],
        placeholder: String,
        required: Boolean,
        searchPrefix: String,
        valueProperty: {
            type: String,
            default: 'ID'
        },
        displayedProperty: {
            type: String,
            default: 'name'
        }
    },
    data() {
        return {
            currentHoverIndex: -1,
            debounceTimer: null,
            displayedText: '',
            items: [],
            lastModelValue: null,
            loading: false,
            noResult: false,
            searchText: '',
            selecting: false
        };
    },
    computed: {
        displayedItem() {
            const valueProperty = this.valueProperty;
            const displayedProperty = this.displayedProperty;
            return function(item) {
                const value = item[valueProperty];
                const displayed = item[displayedProperty];
                if (value && displayed)
                    return value + ': ' + displayed;
                return value || displayed || '';
            }
        },
        filteredItems() {
            if (!this.searchText)
                return this.items;

            let results = [];
            const searched = this.searchText.toLowerCase();
            for (let item of this.items)
            {
                let property = String(item[this.valueProperty]).toLowerCase();
                if (property.includes(searched))
                {
                    results.push(item);
                    continue;
                }

                property = String(item[this.displayedProperty]).toLowerCase();
                if (property.includes(searched))
                {
                    results.push(item);
                    continue;
                }
            }
            return results;
        }
    },
    watch: {
        modelValue(newValue) {
            if (newValue != this.lastModelValue)
                this.displayedText = String(newValue);
        }
    },
    methods: {
        debounceFetch(searchText) {
            if (this.debounceTimer)
                clearTimeout(this.debounceTimer);
            this.debounceTimer = setTimeout(() => {
                this.fetchItems(searchText);
            }, 500);
        },
        cancelDebounce() {
            if (this.debounceTimer) {
                clearTimeout(this.debounceTimer);
                this.debounceTimer = null;
            }
        },
        async fetchItems(searchText) {
            if (!searchText) {
                this.items = [];
                this.noResult = false;
                return;
            }
            
            try {
                this.loading = true;
                if (this.searchPrefix == '/api/part/view')
                {
                    const updateItems = response => {
                        this.items = response.items;
                        this.noResult = (this.filteredItems.length == 0);
                        if (!this.noResult)
                            this.loading = false;
                    };
                    const response = await collectPartPages({onProgress: updateItems});
                    updateItems(response);
                    this.noResult = (this.filteredItems.length == 0);
                    this.loading = false;
                    return;
                }

                const params = {
                    filter: 'name#' + searchText,
                    pageIndex: 1, pageSize: 100
                }
                const response = await axios.get(this.searchPrefix, 
                                                 {params: params});
                if (response.data && response.data.items)
                    this.items = response.data.items;
                else
                    this.items = [];
            } catch (error) {
                console.error('Error fetching items:', error);
                this.items = [];
            }
            this.noResult = (this.filteredItems.length == 0);
            this.loading = false;
        },
        inputChanged() {
            if (this.clearSelectionOnInput) this.$emit('update:modelValue', '');
            this.debounceFetch(this.searchText);
        },
        inputCleared() {
            this.searchText = '';
            this.displayedText = '';
            this.$emit('update:modelValue', '');
        },
        selectItem(item) {
            this.searchText = String(item[this.valueProperty]);
            this.displayedText = this.displayedItem(item);
            this.$emit('selected', item);
            this.lastModelValue = item[this.valueProperty]
            this.$emit('update:modelValue', this.lastModelValue);
            this.hideDropdown();
        },
        selectOption() {
            if (this.filteredItems.length > 0)
                this.selectItem(this.filteredItems[0]);
        },
        hideDropdown() {
            if (this.selecting == true)
                setTimeout(() => { this.selecting = false; }, 200);
        },
        showDropdown() {
            if (!this.selecting)
                setTimeout(() => { this.$refs.input.focus(); }, 200);
            this.selecting = true;
        },
        getIndex(value) {
            for (let i=0; i<this.items.length; i++)
            {
                if (this.items[i][this.valueProperty] == value)
                    return i;
            };
            return null;
        }
    },
    beforeUnmount() {
        this.cancelDebounce();
    }
};
</script>
