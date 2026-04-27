<template>
<div class="list-page">
    <section class="list-headerCard">
        <div class="list-headerIntro">
            <p class="list-eyebrow">{{ $t('navigation.Parts') }}</p>
            <h2>{{ $t('part.Part') }}</h2>
            <p class="list-summary">
                {{ $t('searchBar.List summary', { count: pagination.itemCount, shown: currentItemCount }) }}
            </p>
        </div>
        <div class="list-toolbar">
            <div class="list-toolbarPrimary">
                <div class="button-filter" 
                    :class="propertFilterEnabled ? 'button-filter-enabled' : ''"
                    @click="togglePropertyFilter">
                    <IconFilter />
                </div>
                <SearchBar ref="searchBar" :searchType="'part'" :defaultField="'name'" 
                    :fields="{ID: 'ID', name: 'Name', functionality: 'Type', 
                              sequence: 'Sequence'}" 
                    :allowEmpty="true" @submit="search" />
            </div>
            <div class="list-toolbarAction">
                <RouterLink to="/upload/part">
                    <button class="button-upload" @click="uploadClicked">
                        {{ $t('part.Upload') }}
                    </button>
                </RouterLink>
            </div>
        </div>
        <div class="list-filtersPanel">
            <ul class="list-filter">
                <li v-for="filter in presetFilters" :key="filter.name"
                    class="list-filter-item"
                    :class="{ 'list-filter-selectedItem': isPresetFilterActive(filter) }"
                    @click="setFilterAndSearch(filter)">
                    {{ displayedPartType(filter.name) }}
                </li>
            </ul>
            <AdvancedFilter v-show="propertFilterEnabled" ref="advancedFilter"
                :fields="propertyFields" 
                :fieldNamePlaceholder="$t('part.(Select a property)')" 
                @submit="search" />
        </div>
    </section>

    <PaginationBar :itemCount="pagination.itemCount" :pageIndex="pageIndex" 
        :pageSize="pageSize" @changed="fetchList" />

    <section class="list-tableSection">
        <div v-if="hasItems" class="table-scroll">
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
        </div>
        <div v-else class="list-emptyState">
            {{ $t('searchBar.No items found') }}
        </div>
    </section>

    <PaginationBar :itemCount="pagination.itemCount" :pageIndex="pageIndex" 
        :pageSize="pageSize" @changed="fetchList" />
</div>
</template>

<script>
import AdvancedFilter from '@/components/AdvancedFilter.vue';
import BaseView from './BaseView.vue';
import IconFilter from '@/components/icons/IconFilter.vue';
import PaginationBar from '@/components/PaginationBar.vue';
import SearchBar from '@/components/SearchBar.vue';

export default {
    extends: BaseView,
    components: {
        AdvancedFilter,
        IconFilter,
        PaginationBar,
        SearchBar
    },
    data() {
        return {
            entityType: 'part',
            entityLabelKey: 'navigation.Parts',
            operatorMap: {
                ID: '=', name: '#', functionality: '#', sequence: '#'
            },
            propertyFields: {strength: 'Strength'},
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
        isPresetFilterActive(filter) {
            return this.searchBar &&
                   this.searchBar.selectedField === filter.field &&
                   this.searchBar.searchText === filter.value;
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
                propertyFilter = this.$refs.advancedFilter.buildFilter();
            if (this.filter == filter && 
                this.extraParameters['propertyFilter'] == propertyFilter)
                return;
            
            this.filter = filter;
            this.pageIndex = 1;
            this.extraParameters['propertyFilter'] = propertyFilter;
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
