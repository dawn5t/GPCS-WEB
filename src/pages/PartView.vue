<template>
<div>
    <div class="title-component">
        <SearchBar ref="searchBar" :searchType="'part'" :defaultField="'name'" 
            :fields="{ID: 'ID', name: 'Name', functionality: 'Type', 
                      sequence: 'Sequence'}" 
            :allowEmpty="true" @submit="search" />
        <div>
            <RouterLink to="/upload/part">
                <button class="button-upload" @click="uploadClicked">
                    {{ $t('part.Upload') }}
                </button>
            </RouterLink>
        </div>
    </div>
    <div class="title-component">
        <ul class="list-filter">
            <li v-for="filter in presetFilters" class="list-filter-item" 
                @click="setFilterAndSearch(filter)">
                {{ displayedPartType(filter.name) }}
            </li>
            <li class="list-filter-item" 
                :class="propertFilterEnabled ? 'list-filter-selectedItem' : ''"
                @click="togglePropertyFilter">
                {{ $t('part.Property') }}
            </li>
        </ul>
        <PropertySearchBar v-show="propertFilterEnabled" ref="propertySearchBar"
            :properties="propertyFields" @submit="search"/>
    </div>
    
    <PaginationBar :itemCount="pagination.itemCount" :pageIndex="pageIndex" 
        :pageSize="pageSize" @changed="fetchList" />
    
    <table class="table-view">
    <thead>
        <tr>
            <th>{{ $t('part.ID') }}</th>
            <th>{{ $t('part.Name') }}</th>
            <th>{{ $t('part.Functionality') }}</th>
            <th>{{ $t('part.Sequence') }}</th>
        </tr>
    </thead>
    <tbody>
        <tr v-for="part in items" :key="part.ID">
            <td>
                <RouterLink :to="{name: 'part', params: {ID: part.ID}}">
                {{ part.ID }}
                </RouterLink>
            </td>
            <td>
                <RouterLink :to="{name: 'part', params: {ID: part.ID}}">
                {{ part.name }}
                </RouterLink>
            </td>
            <td>{{ part.functionality }}</td>
            <td>
                <span class="sequence sequence-list">
                    <span>{{ part.sequence.substring(0, 80) }}</span>
                    <RouterLink v-if="part.sequence.length > 80" 
                                :to="{name: 'part', params: {ID: part.ID}}" 
                                title="View more">...</RouterLink>
                </span>
            </td>
        </tr>
    </tbody>
    </table>
    
    <PaginationBar :itemCount="pagination.itemCount" :pageIndex="pageIndex" 
        :pageSize="pageSize" @changed="fetchList" />
</div>
</template>

<script>
import axios from 'axios';
import BaseView from './BaseView.vue';
import PaginationBar from '@/components/PaginationBar.vue';
import PropertySearchBar from '@/components/PropertySearchBar.vue';
import SearchBar from '@/components/SearchBar.vue';

export default {
    extends: BaseView,
    components: {
        PaginationBar,
        PropertySearchBar,
        SearchBar
    },
    data() {
        return {
            entityType: 'part',
            operatorMap: {
                ID: '=', name: '#', functionality: '#', sequence: '#'
            },
            propertyFields: {strength: 'Strength'},
            propertyFilter: '',
            propertFilterEnabled: false,
            presetFilters: [
                {
                    name: 'Promoter',
                    field: 'functionality', 
                    value: 'promoter'
                },
                {
                    name: 'Ribosome binding site',
                    field: 'functionality', 
                    value: 'RBS'
                },
                {
                    name: 'Coding sequence',
                    field: 'functionality', 
                    value: 'CDS'
                },
                {
                    name: 'Terminator',
                    field: 'functionality', 
                    value: 'terminator'
                }
            ]
        }
    },
    computed: {
        displayedPartType() {
            let _this = this;
            return function(typeName) {
                return _this.$t('part.functionalities.' + typeName);
            }
        },
        selectedField() {
            if (this.searchBar)
                return this.searchBar.selectedField;
            return '';
        }
    },
    methods: {
        async fetchList(pageIndex = 1) {
            try {
                const response = await axios.get(
                    '/api/' + this.entityType + '/view', 
                    {params: {filter: this.filter, 
                              propertyFilter: this.propertyFilter, 
                              pageIndex: pageIndex, pageSize: this.pageSize}});
                this.items = response.data.items;
                this.pagination = response.data.pagination;
                this.pageIndex = pageIndex;
            } catch (error) {
                console.error('Error fetching items:', error);
            }
        },
        setFilterAndSearch(filter) {
            const searchBar = this.$refs.searchBar;
            searchBar.selectedField = filter.field;
            searchBar.searchText = filter.value;
            this.search();
        },
        async search() {
            let filter = this.getFilterString();
            let propertyFilter = '';
            if (this.propertFilterEnabled)
                propertyFilter = this.$refs.propertySearchBar.buildFilter();
            if (this.filter == filter && this.propertyFilter == propertyFilter)
                return;
            
            this.filter = filter;
            this.propertyFilter = propertyFilter;
            await this.fetchList(this.pageIndex);
        },
        togglePropertyFilter() {
            this.propertFilterEnabled = !this.propertFilterEnabled;
            this.search();
        }
    },
    mounted() {
        this.searchBar = this.$refs.searchBar;
    }
}
</script>
