<template>
<div>
    <div class="title-component">
        <SearchBar ref="searchBar" :searchType="'part'" :defaultField="'name'" 
                   :fields="{ID: 'ID', name: 'Name', functionality: 'Type', 
                             sequence: 'Sequence'}" @submit="search" />
        <div>
            <RouterLink to="/upload/part">
                <button class="button-upload" @click="uploadClicked">{{ $t('part.Upload') }}</button>
            </RouterLink>
        </div>
    </div>
    <div class="title-component">
        <ul class="list-filter">
            <li v-for="filter in presetFilters" class="list-filter-item" 
                @click="setFilterAndSearch(filter)">
                {{ displayedPartType(filter.name) }}
            </li>
        </ul>
    </div>
    
    <div class="navigation-page">
        <VueAwesomePaginate v-if="pagination.itemCount > pageSize" 
            :total-items="pagination.itemCount" :items-per-page="pageSize" 
            v-model="pagination.pageIndex" 
            @click="fetchList" />
    </div>
    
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
    
    <div class="navigation-page">
        <VueAwesomePaginate v-if="pagination.itemCount > pageSize" 
            :total-items="pagination.itemCount" :items-per-page="pageSize" 
            v-model="pagination.pageIndex" 
            @click="fetchList" />
    </div>
</div>
</template>

<script>
import BaseView from './BaseView.vue';

export default {
    extends: BaseView,
    data() {
        return {
            entityType: 'part',
            operatorMap: {
                ID: '=', name: '#', functionality: '#', sequence: '#'
            },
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
        }
    },
    methods: {
        setFilterAndSearch(filter) {
            const searchBar = this.$refs.searchBar;
            searchBar.selectedField = filter.field;
            searchBar.searchText = filter.value;
            this.search();
        }
    }
}
</script>
