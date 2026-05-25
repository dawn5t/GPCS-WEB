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
            <div class="list-activeFilters" :class="{ 'list-activeFilters-idle': !hasActiveFilters }">
                <span>{{ hasActiveFilters ? $t('part.Active filters') : $t('part.All filters') }}</span>
                <button type="button"
                    :class="{ 'list-activeFilters-placeholderButton': !hasActiveFilters }"
                    :disabled="!hasActiveFilters"
                    @click="clearFilters">
                    {{ $t('part.Clear filters') }}
                </button>
            </div>
        </div>
    </section>

    <PaginationBar :itemCount="pagination.itemCount" :pageIndex="pageIndex" 
        :pageSize="pageSize" @changed="fetchList" />

    <section class="list-tableSection">
        <div v-if="hasItems" class="catalog-list">
            <article v-for="part in items" :key="part.ID" class="catalog-card">
                <div class="catalog-cardMain">
                    <div class="catalog-cardTitleRow">
                        <RouterLink class="catalog-cardTitle" :to="{name: 'part', params: {ID: part.ID}}">
                            {{ part.name }}
                        </RouterLink>
                        <span class="catalog-id">{{ $t('part.ID') }} {{ part.ID }}</span>
                    </div>
                    <div class="catalog-cardMeta">
                        <span class="catalog-typeBadge">{{ displayedPartType(part.functionality || 'Other') }}</span>
                        <span>{{ $t('part.Sequence length', { count: sequenceLength(part) }) }}</span>
                    </div>
                    <div class="catalog-sequenceBlock">
                        <span class="catalog-sectionLabel">{{ $t('part.Sequence preview') }}</span>
                        <span class="sequence sequence-list">{{ sequencePreview(part) }}</span>
                    </div>
                </div>
                <RouterLink class="catalog-cardAction" :to="{name: 'part', params: {ID: part.ID}}">
                    {{ $t('part.View details') }}
                </RouterLink>
            </article>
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
import axios from 'axios';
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
            activePresetFilter: null,
            partPresetFilterBatchSize: 4,
            partPresetFilterCache: {},
            partPresetFilterFetchPageLimit: 60,
            pageSize: 20,
            operatorMap: {
                ID: '=', name: '#', functionality: '#', sequence: '#'
            },
            propertyFields: {strength: 'Strength'},
            propertFilterEnabled: false,
            presetFilters: [
                {
                    name: 'Promoter',
                    field: 'functionality', 
                    value: 'Promoter',
                    operator: '='
                },
                {
                    name: 'Ribosome binding site',
                    field: 'functionality', 
                    value: 'RBS',
                    operator: '='
                },
                {
                    name: 'Coding sequence',
                    field: 'functionality', 
                    value: 'CDS',
                    operator: '='
                },
                {
                    name: 'Terminator',
                    field: 'functionality', 
                    value: 'Terminator',
                    operator: '='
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
        },
        hasActiveFilters() {
            return Boolean(this.filter || this.extraParameters['propertyFilter']);
        }
    },
    methods: {
        isPresetFilterActive(filter) {
            return this.filter === this.getPresetFilterString(filter);
        },
        async setFilterAndSearch(filter) {
            const searchBar = this.$refs.searchBar;
            searchBar.selectedField = filter.field;
            searchBar.searchText = filter.value;
            searchBar.validateInput();
            this.activePresetFilter = filter;
            await this.applySearch(this.getPresetFilterString(filter));
        },
        getPresetFilterString(filter) {
            const operator = filter.operator || this.operatorMap[filter.field] || '=';
            return filter.field + operator + filter.value;
        },
        sequenceLength(part) {
            if (!(part && part.sequence))
                return 0;
            return part.sequence.length;
        },
        sequencePreview(part) {
            if (!(part && part.sequence))
                return '';
            if (part.sequence.length <= 120)
                return part.sequence;
            return part.sequence.substring(0, 120) + '...';
        },
        async clearFilters() {
            if (this.searchBar)
            {
                this.searchBar.selectedField = 'name';
                this.searchBar.searchText = '';
                this.searchBar.validateInput();
            }
            if (this.$refs.advancedFilter)
                this.$refs.advancedFilter.searchCriteria = [{name: '', operator: '=', value: ''}];
            this.activePresetFilter = null;
            this.filter = '';
            this.extraParameters['propertyFilter'] = '';
            this.pageIndex = 1;
            await this.fetchList(this.pageIndex);
        },
        async search() {
            if (!this.searchBarMatchesPresetFilter())
                this.activePresetFilter = null;
            let filter = this.activePresetFilter ?
                         this.getPresetFilterString(this.activePresetFilter) :
                         this.getFilterString();
            await this.applySearch(filter);
        },
        async applySearch(filter) {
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
        async fetchList(pageIndex = 1) {
            if (!this.activePresetFilter ||
                this.filter !== this.getPresetFilterString(this.activePresetFilter))
            {
                await BaseView.methods.fetchList.call(this, pageIndex);
                return;
            }

            const requestSequence = ++this.fetchSequence;
            try {
                const responseItems = await this.fetchPresetFilterPages();
                if (requestSequence != this.fetchSequence)
                    return;

                const startIndex = (pageIndex - 1) * this.pageSize;
                this.items = responseItems.slice(startIndex, startIndex + this.pageSize);
                this.pagination = {
                    itemCount: responseItems.length,
                    pageIndex: pageIndex
                };
                this.pageIndex = pageIndex;
            } catch (error) {
                if (requestSequence == this.fetchSequence)
                {
                    this.items = [];
                    this.pagination = {itemCount: 0, pageIndex: pageIndex};
                    this.pageIndex = pageIndex;
                }
                console.error('Error fetching part preset filter items:', error);
            }
        },
        async fetchPresetFilterPages() {
            const cacheKey = [
                this.filter,
                this.extraParameters['propertyFilter'] || '',
                this.pageSize
            ].join('::');
            if (this.partPresetFilterCache[cacheKey])
                return this.partPresetFilterCache[cacheKey];

            const collectedItems = [];
            for (let pageStart = 1; pageStart <= this.partPresetFilterFetchPageLimit;
                 pageStart += this.partPresetFilterBatchSize)
            {
                const pageEnd = Math.min(pageStart + this.partPresetFilterBatchSize - 1,
                                         this.partPresetFilterFetchPageLimit);
                const requests = [];
                for (let pageIndex = pageStart; pageIndex <= pageEnd; pageIndex++)
                    requests.push(this.fetchPresetFilterPage(pageIndex));

                const pageItems = await Promise.all(requests);
                const lastPageIndex = pageItems.findIndex(items => items.length < this.pageSize);
                const pagesToAppend = lastPageIndex >= 0 ?
                                      pageItems.slice(0, lastPageIndex + 1) :
                                      pageItems;
                pagesToAppend.forEach(items => collectedItems.push(...items));
                if (lastPageIndex >= 0)
                    break;
            }
            this.partPresetFilterCache[cacheKey] = collectedItems;
            return collectedItems;
        },
        async fetchPresetFilterPage(pageIndex) {
            const response = await axios.get('/api/part/view', {
                params: {
                    filter: this.filter,
                    pageIndex: pageIndex,
                    pageSize: this.pageSize,
                    propertyFilter: this.extraParameters['propertyFilter'] || ''
                }
            });
            return response.data.items || [];
        },
        searchBarMatchesPresetFilter() {
            if (!this.activePresetFilter || !this.searchBar)
                return false;
            return this.searchBar.selectedField === this.activePresetFilter.field &&
                   this.searchBar.searchText === this.activePresetFilter.value;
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
