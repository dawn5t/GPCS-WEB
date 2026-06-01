<template>
<div class="advanced-page">
    <section class="advanced-pageHero">
        <div>
            <p class="detail-eyebrow">{{ $t('home.Advanced Search') }}</p>
            <h2>{{ $t('searchBar.Advanced title') }}</h2>
            <p class="form-summary">{{ $t('searchBar.Advanced summary') }}</p>
        </div>
    </section>

    <section class="advanced-pagePanel">
        <AdvancedSearchBar ref="advancedSearch" 
            @entityChanged="onEntityChanged" @submit="search"/>
    </section>

    <PaginationBar :itemCount="pagination.itemCount" :pageIndex="pageIndex" 
        :pageSize="pageSize" @changed="fetchList" />

    <section class="advanced-pagePanel">
        <div class="list-headerIntro">
            <p class="list-eyebrow">{{ $t('searchBar.entityType.' + entityType) }}</p>
            <h3>{{ $t('searchBar.Advanced results') }}</h3>
            <p class="list-summary">
                {{ $t('searchBar.List summary', { count: pagination.itemCount, shown: items ? items.length : 0 }) }}
            </p>
        </div>
        <div v-if="loadError" class="list-errorNotice">
            {{ $t('searchBar.Failed to load results') }}
        </div>
        <p v-else-if="searchLoading" class="list-filterNotice">
            {{ $t('searchBar.Loading filtered results') }}
        </p>
        <div v-else-if="items && items.length > 0" class="table-scroll">
            <table class="table-view">
                <thead>
                    <tr>
                        <th v-for="field in getVisibleFields()" :key="field">
                            {{ $t(entityType + '.' + field[0].toUpperCase() + field.slice(1)) }}
                        </th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="item in items" :key="item.ID">
                        <td class="table-column" v-for="field in getVisibleFields()" :key="field">
                            <RouterLink v-if="field == 'ID' || field == 'name'" 
                                :to="{name: entityType, params: {ID: item.ID}}">
                                {{ displayedValue(item[field]) }}
                            </RouterLink>
                            <span v-else>{{ displayedValue(item[field]) }}</span>
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
        <div v-else class="list-emptyState">
            {{ $t('searchBar.No items found') }}
        </div>
        <p v-if="resultsMayBeIncomplete" class="list-filterNotice">
            {{ $t('searchBar.Filter results may be incomplete') }}
        </p>
    </section>

    <PaginationBar :itemCount="pagination.itemCount" :pageIndex="pageIndex" 
        :pageSize="pageSize" @changed="fetchList" />
</div>
</template>

<script>
import AdvancedSearchBar from '@/components/AdvancedSearchBar.vue';
import PaginationBar from '@/components/PaginationBar.vue';
import { searchPartItems } from '@/utils/partSearch.js';
import { collectViewPages } from '@/utils/viewSearch.js';

export default {
    data() {
        return {
            items: [],
            fieldMapping: {
                context: ['ID', 'name', 'type', 'host'],
                part: ['ID', 'name', 'functionality', 'sequence'],
                experiment: ['ID', 'name', 'date', 'author'],
                method: ['ID', 'name', 'date', 'author']
            },
            pagination: {itemCount: 0, pageIndex: 1},
            pageIndex: 1,
            pageSize: 100,
            fetchSequence: 0,
            loadError: false,
            searchLoading: false,
            resultsMayBeIncomplete: false,
            entityType: 'context'
        };
    },
    components: {
        AdvancedSearchBar,
        PaginationBar
    },
    computed: {
        displayedValue() {
            return function(value) {
                if (typeof value == 'number')
                    return value;
                if (typeof value == 'string')
                {
                    if (value.length <= 80)
                        return value;
                    return value.substring(0, 80) + '...';
                }
                return ''
            }
        }
    },
    methods: {
        async fetchList(pageIndex = 1) {
            const requestSequence = ++this.fetchSequence;
            this.searchLoading = true;
            try {
                const response = this.entityType == 'part' ?
                                 await searchPartItems(this.filter, {
                                     onProgress: response =>
                                         this.applySearchResponse(response, pageIndex,
                                                                  requestSequence)
                                 }) :
                                 await collectViewPages(this.entityType, {
                                     filter: this.filter,
                                     pageSize: this.pageSize
                                 });
                this.applySearchResponse(response, pageIndex, requestSequence);
            } catch (error) {
                if (requestSequence == this.fetchSequence)
                {
                    this.items = [];
                    this.pagination = {itemCount: 0, pageIndex: pageIndex};
                    this.resultsMayBeIncomplete = false;
                    this.loadError = true;
                    this.pageIndex = pageIndex;
                }
                console.error('Error fetching items:', error);
            } finally {
                if (requestSequence == this.fetchSequence)
                    this.searchLoading = false;
            }
        },
        applySearchResponse(response, pageIndex, requestSequence) {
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
        async search() {
            this.filter = this.$refs.advancedSearch.buildFilter();
            await this.fetchList();
        },
        getVisibleFields() {
            if (this.entityType in this.fieldMapping)
                return this.fieldMapping[this.entityType]
            return [];
        },
        onEntityChanged() {
            this.fetchSequence++;
            this.entityType = this.$refs.advancedSearch.selectedEntity;
            this.items = [];
            this.pagination = {itemCount: 0, pageIndex: 1};
            this.resultsMayBeIncomplete = false;
            this.loadError = false;
            this.searchLoading = false;
            this.pageIndex = 1;
        }
    }
};
</script>
