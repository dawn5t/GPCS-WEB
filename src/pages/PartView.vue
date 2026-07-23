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
            <p v-if="resultsMayBeIncomplete" class="list-filterNotice">
                {{ $t('searchBar.Filter results may be incomplete') }}
            </p>
            <p v-if="partSearchLoading" class="list-filterNotice">
                {{ $t('searchBar.Loading filtered results') }}
            </p>
        </div>
    </section>

    <section
        v-if="selectedPartIDs.length > 0"
        class="part-selectionBar">
        <div class="part-selectionBar-summary">
            <strong>
                {{ $t('partSelectionExport.Selected count', {
                    count: selectedPartIDs.length,
                }) }}
            </strong>
            <button type="button" @click="clearPartSelection">
                {{ $t('partSelectionExport.Clear selection') }}
            </button>
        </div>
        <PartSelectionExport :rootPartIDs="selectedPartIDs" />
    </section>

    <PaginationBar :itemCount="pagination.itemCount" :pageIndex="pageIndex" 
        :pageSize="pageSize" @changed="fetchList" />

    <section class="list-tableSection">
        <div v-if="loadError" class="list-errorNotice">
            {{ $t('searchBar.Failed to load results') }}
        </div>
        <div v-else-if="hasItems" class="catalog-list">
            <article
                v-for="part in items"
                :key="part.ID"
                class="catalog-card"
                :class="{ 'catalog-card-selected': isPartSelected(part.ID) }">
                <div class="catalog-cardMain">
                    <div class="catalog-cardTitleRow">
                        <label class="part-selectionToggle">
                            <input
                                type="checkbox"
                                :checked="isPartSelected(part.ID)"
                                @change="setPartSelected(
                                    part.ID,
                                    $event.target.checked,
                                )" />
                            <span class="sr-only">
                                {{ $t('partSelectionExport.Select Part', {
                                    name: part.name,
                                }) }}
                            </span>
                        </label>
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
import BaseView from './BaseView.vue';
import IconFilter from '@/components/icons/IconFilter.vue';
import PaginationBar from '@/components/PaginationBar.vue';
import PartSelectionExport from '@/components/PartSelectionExport.vue';
import SearchBar from '@/components/SearchBar.vue';
import {
    updatePartSelection,
} from '@/utils/gpcsPartExportSelection.js';
import {
    collectPartPages,
    searchPartItems,
    shouldFilterPartsLocally,
} from '@/utils/partSearch.js';

import '@/assets/PartSelectionExport.css';

export default {
    extends: BaseView,
    components: {
        AdvancedFilter,
        IconFilter,
        PaginationBar,
        PartSelectionExport,
        SearchBar
    },
    data() {
        return {
            entityType: 'part',
            entityLabelKey: 'navigation.Parts',
            activePresetFilter: null,
            deferInitialFetch: true,
            pageSize: 20,
            operatorMap: {
                ID: '=', name: '#', functionality: '#', sequence: '#'
            },
            propertyFields: {strength: 'Strength'},
            propertFilterEnabled: false,
            partSearchLoading: false,
            selectedPartIDs: [],
            presetFilters: [
                {
                    name: 'Promoter',
                    field: 'functionality', 
                    value: 'Promoter',
                    operator: '#'
                },
                {
                    name: 'Ribosome binding site',
                    field: 'functionality', 
                    value: 'RBS',
                    operator: '#'
                },
                {
                    name: 'Coding sequence',
                    field: 'functionality', 
                    value: 'CDS',
                    operator: '#'
                },
                {
                    name: 'Terminator',
                    field: 'functionality', 
                    value: 'Terminator',
                    operator: '#'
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
    watch: {
        '$route.query': {
            async handler() {
                if (this.routeStateMatchesCurrentState())
                    return;
                this.restoreStateFromRoute();
                await this.fetchList(this.pageIndex, false);
            }
        }
    },
    methods: {
        isPartSelected(ID) {
            return this.selectedPartIDs.includes(String(ID));
        },
        setPartSelected(ID, checked) {
            this.selectedPartIDs = updatePartSelection(
                this.selectedPartIDs,
                ID,
                checked,
            );
        },
        clearPartSelection() {
            this.selectedPartIDs = [];
        },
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
        getRouteValue(value) {
            if (Array.isArray(value))
                return value[0] || '';
            return value || '';
        },
        getRoutePageIndex() {
            const page = Number(this.getRouteValue(this.$route.query.page));
            if (Number.isInteger(page) && page > 0)
                return page;
            return 1;
        },
        routeStateMatchesCurrentState() {
            const query = this.$route.query;
            return this.getRouteValue(query.filter) == this.filter &&
                   this.getRouteValue(query.propertyFilter) ==
                   (this.extraParameters['propertyFilter'] || '') &&
                   this.getRoutePageIndex() == this.pageIndex;
        },
        parseSingleCriterion(filter) {
            if (!filter)
                return null;
            const match = filter.match(/^([^=#@<>]+)(<=|>=|=|#|@|<|>)(.*)$/);
            if (!match)
                return null;
            return {
                field: match[1],
                operator: match[2],
                value: match[3]
            };
        },
        parseFilterCriteria(filter) {
            if (!filter)
                return [];
            return filter.split(',')
                .map(criterion => this.parseSingleCriterion(criterion))
                .filter(Boolean);
        },
        restoreStateFromRoute() {
            const query = this.$route.query;
            const filter = this.getRouteValue(query.filter);
            const propertyFilter = this.getRouteValue(query.propertyFilter);
            this.filter = filter;
            this.extraParameters['propertyFilter'] = propertyFilter;
            this.pageIndex = this.getRoutePageIndex();
            this.propertFilterEnabled = Boolean(propertyFilter);
            this.activePresetFilter = this.presetFilters.find(presetFilter =>
                this.getPresetFilterString(presetFilter) == filter
            ) || null;
            this.restoreSearchControls(filter, propertyFilter);
        },
        restoreSearchControls(filter, propertyFilter) {
            const criterion = this.parseSingleCriterion(filter);
            if (this.searchBar)
            {
                this.searchBar.selectedField = criterion ? criterion.field : 'name';
                this.searchBar.searchText = criterion ? criterion.value : '';
                this.searchBar.validateInput();
            }

            if (this.$refs.advancedFilter)
            {
                const criteria = this.parseFilterCriteria(propertyFilter);
                this.$refs.advancedFilter.searchCriteria = criteria.length > 0 ?
                    criteria.map(criterion => ({
                        name: criterion.field,
                        operator: criterion.operator,
                        value: criterion.value
                    })) :
                    [{name: '', operator: '=', value: ''}];
            }
        },
        buildRouteQuery(pageIndex = this.pageIndex) {
            const query = {};
            const propertyFilter = this.extraParameters['propertyFilter'] || '';
            if (this.filter)
                query.filter = this.filter;
            if (propertyFilter)
                query.propertyFilter = propertyFilter;
            if (pageIndex > 1)
                query.page = String(pageIndex);
            return query;
        },
        routeQueryEquals(query) {
            const currentQuery = this.$route.query;
            return this.getRouteValue(currentQuery.filter) == (query.filter || '') &&
                   this.getRouteValue(currentQuery.propertyFilter) ==
                   (query.propertyFilter || '') &&
                   this.getRouteValue(currentQuery.page) == (query.page || '');
        },
        async syncRouteQuery(pageIndex = this.pageIndex) {
            const query = this.buildRouteQuery(pageIndex);
            if (this.routeQueryEquals(query))
                return;
            await this.$router.push({path: this.$route.path, query: query});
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
            await this.syncRouteQuery(this.pageIndex);
            await this.fetchList(this.pageIndex, false);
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
            await this.syncRouteQuery(this.pageIndex);
            await this.fetchList(this.pageIndex, false);
        },
        async fetchList(pageIndex = 1, updateRoute = true) {
            if (updateRoute)
            {
                this.pageIndex = pageIndex;
                await this.syncRouteQuery(pageIndex);
            }

            const propertyFilter = this.extraParameters['propertyFilter'] || '';
            if (!this.filter && !propertyFilter)
            {
                this.partSearchLoading = false;
                await BaseView.methods.fetchList.call(this, pageIndex);
                return;
            }

            const requestSequence = ++this.fetchSequence;
            this.partSearchLoading = true;
            try {
                const shouldFilterLocally = shouldFilterPartsLocally(this.filter);
                const response = shouldFilterLocally ?
                                 await searchPartItems(this.filter, {
                                     propertyFilter: propertyFilter,
                                     onProgress: response =>
                                         this.applyPartResponse(response, pageIndex,
                                                                requestSequence)
                                 }) :
                                 await collectPartPages({
                                     filter: this.filter,
                                     propertyFilter: propertyFilter,
                                     pageSize: this.pageSize,
                                     onProgress: response =>
                                         this.applyPartResponse(response, pageIndex,
                                                                requestSequence)
                                 });
                this.applyPartResponse(response, pageIndex, requestSequence);
            } catch (error) {
                if (requestSequence == this.fetchSequence)
                {
                    this.items = [];
                    this.pagination = {itemCount: 0, pageIndex: pageIndex};
                    this.resultsMayBeIncomplete = false;
                    this.loadError = true;
                    this.pageIndex = pageIndex;
                }
                console.error('Error fetching part preset filter items:', error);
            } finally {
                if (requestSequence == this.fetchSequence)
                    this.partSearchLoading = false;
            }
        },
        applyPartResponse(response, pageIndex, requestSequence) {
            if (requestSequence != this.fetchSequence)
                return;

            const startIndex = (pageIndex - 1) * this.pageSize;
            this.items = response.items.slice(startIndex, startIndex + this.pageSize);
            this.pagination = {
                itemCount: response.items.length,
                pageIndex: pageIndex
            };
            this.resultsMayBeIncomplete = response.complete !== false &&
                                          response.truncated;
            this.loadError = false;
            this.pageIndex = pageIndex;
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
        this.restoreStateFromRoute();
        this.fetchList(this.pageIndex, false);
    }
}
</script>
