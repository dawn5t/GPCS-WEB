<template>
<div class="list-page object-catalog" :aria-busy="listLoading">
    <section class="list-headerCard">
        <PageHeader :title="$t('context.Context')" :eyebrow="$t('navigation.Contexts')">
            <p v-if="!listLoading && !loadError" class="list-summary">{{ $t('searchBar.List summary', { count: pagination.itemCount, shown: currentItemCount }) }}</p>
        </PageHeader>
        <div class="list-toolbar">
            <SearchBar ref="searchBar" :searchType="'context'" :defaultField="'name'" 
                       :fields="{ID: 'ID', name: 'Name', contextType: 'Type', 
                                 host: 'Host', partID: 'Part ID'}" 
                       @submit="search" />
            <div class="list-toolbarAction">
                <RouterLink class="gpcs-button" to="/upload/context" @click.capture="uploadClicked">
                    {{ $t('context.Upload') }}
                </RouterLink>
            </div>
        </div>
        <details class="list-filtersPanel context-facetPanel catalog-facets" @toggle="onFacetToggle">
            <summary>{{ catalogCopy.filters }}</summary>
            <p v-if="facetsLoading" role="status">{{ catalogCopy.loading }}</p>
            <p v-if="facetsError" role="alert">{{ $t('searchBar.Failed to load results') }} <button type="button" @click="loadFacetOptions">{{ catalogCopy.retry }}</button></p>
            <div class="context-filterGroup">
                <span class="context-filterLabel">{{ $t('context.Filter by type') }}</span>
                <ul class="list-filter context-facetList">
                    <li v-for="typeName in displayedTypeOptions" :key="typeName">
                        <button type="button" :aria-pressed="selectedTypes.includes(typeName)" @click="toggleTypeFilter(typeName)">{{ displayedContextType(typeName) }}</button>
                    </li>
                </ul>
            </div>
            <div class="context-filterGroup">
                <span class="context-filterLabel">{{ $t('context.Filter by host') }}</span>
                <ul class="list-filter context-facetList">
                    <li v-for="hostName in hostOptions" :key="hostName">
                        <button type="button" :aria-pressed="selectedHosts.includes(hostName)" @click="toggleHostFilter(hostName)">{{ hostName }}</button>
                    </li>
                </ul>
            </div>
            <div class="list-activeFilters" :class="{ 'list-activeFilters-idle': !hasActiveFilters }">
                <span>{{ hasActiveFilters ? $t('context.Active filters') : $t('context.All filters') }}</span>
                <button type="button"
                    :class="{ 'list-activeFilters-placeholderButton': !hasActiveFilters }"
                    :disabled="!hasActiveFilters"
                    @click="clearFilters">
                    {{ $t('context.Clear filters') }}
                </button>
            </div>
            <p v-if="facetResultsMayBeIncomplete || facetOptionsIncomplete" class="list-filterNotice">
                {{ $t('context.Filter results may be incomplete') }}
            </p>
        </details>
    </section>

    <section
        v-if="selectedContextIDs.length > 0"
        class="part-selectionBar">
        <div class="part-selectionBar-summary">
            <strong>
                {{ $t('contextSelectionExport.Selected count', {
                    count: selectedContextIDs.length,
                }) }}
            </strong>
            <button type="button" @click="clearContextSelection">
                {{ $t('contextSelectionExport.Clear selection') }}
            </button>
        </div>
        <ContextSelectionExport :rootContextIDs="selectedContextIDs" />
    </section>

    <PaginationBar :itemCount="pagination.itemCount" :pageIndex="pageIndex" 
        :pageSize="pageSize" @changed="fetchList" />

    <section class="list-tableSection">
        <p v-if="listLoading" role="status" class="list-emptyState">{{ catalogCopy.loading }}</p>
        <div v-else-if="loadError" role="alert" class="list-errorNotice">
            {{ $t('searchBar.Failed to load results') }}
            <button type="button" @click="fetchList(pageIndex)">{{ catalogCopy.retry }}</button>
        </div>
        <div v-else-if="hasItems" class="table-scroll" tabindex="0" role="region" :aria-label="$t(entityLabelKey)">
            <table class="table-view">
            <thead>
                <tr>
                    <th class="context-selectionHeader">
                        <label class="part-selectionToggle">
                            <input
                                type="checkbox"
                                :checked="allCurrentPageSelected"
                                @change="setCurrentPageSelected(
                                    $event.target.checked,
                                )" />
                            <span class="sr-only">
                                {{ $t(
                                    'contextSelectionExport.Select current page',
                                ) }}
                            </span>
                        </label>
                    </th>
                    <th scope="col">{{ $t('context.ID') }}</th>
                    <th scope="col">{{ $t('context.Name') }}</th>
                    <th scope="col">{{ $t('context.Type') }}</th>
                    <th scope="col">{{ $t('context.Host') }}</th>
                </tr>
            </thead>
            <tbody>
                <tr
                    v-for="context in items"
                    :key="context.ID"
                    :class="{
                        'context-selectionRow-selected':
                            isContextSelected(context.ID),
                    }">
                    <td>
                        <label class="part-selectionToggle">
                            <input
                                type="checkbox"
                                :checked="isContextSelected(context.ID)"
                                @change="setContextSelected(
                                    context.ID,
                                    $event.target.checked,
                                )" />
                            <span class="sr-only">
                                {{ $t('contextSelectionExport.Select Context', {
                                    name: context.name,
                                }) }}
                            </span>
                        </label>
                    </td>
                    <td>
                        <RouterLink :to="{name: 'context', params: {ID: context.ID}}">
                        {{ context.ID }}
                        </RouterLink>
                    </td>
                    <td>
                        <RouterLink :to="{name: 'context', params: {ID: context.ID}}">
                        {{ context.name }}
                        </RouterLink>
                    </td>
                    <td>{{ context.type }}</td>
                    <td>{{ context.host }}</td>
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
import axios from 'axios';
import BaseView from './BaseView.vue';
import ContextSelectionExport from '@/components/ContextSelectionExport.vue';
import PaginationBar from '@/components/PaginationBar.vue';
import SearchBar from '/src/components/SearchBar.vue';
import {
    updateContextSelection,
} from '@/utils/gpcsContextExportSelection.js';

import '@/assets/ContextSelectionExport.css';
import '@/assets/PartSelectionExport.css';

export default {
    extends: BaseView,
    components: {
        ContextSelectionExport,
        PaginationBar,
        SearchBar
    },
    data() {
        return {
            entityType: 'context',
            entityLabelKey: 'navigation.Contexts',
            contextFetchSequence: 0,
            facetsLoaded: false,
            facetsLoading: false,
            facetsError: false,
            facetOptionsIncomplete: false,
            disposed: false,
            contextFilterFetchPageLimit: 50,
            facetResultsMayBeIncomplete: false,
            contextTypeOptions: ['replication', 'transcription', 'tranlsation', 'other'],
            hostOptions: [],
            lastFilterKey: '',
            operatorMap: {
                ID: '=', name: '#', contextType: '#', host: '#', partID: '@'
            },
            selectedHosts: [],
            selectedTypes: [],
            selectedContextIDs: []
        }
    },
    computed: {
        displayedTypeOptions() {
            return this.contextTypeOptions.filter(Boolean);
        },
        hasFacetFilters() {
            return this.selectedTypes.length > 0 || this.selectedHosts.length > 0;
        },
        hasActiveFilters() {
            return Boolean(this.filter || this.hasFacetFilters);
        },
        activeFilterKey() {
            return [
                this.filter,
                this.selectedTypes.slice().sort().join('|'),
                this.selectedHosts.slice().sort().join('|')
            ].join('::');
        },
        allCurrentPageSelected() {
            return this.items.length > 0 &&
                this.items.every(context =>
                    this.isContextSelected(context.ID));
        },
        displayedContextType() {
            let _this = this;
            return function(typeName) {
                const translated = _this.$t('context.types.' + typeName);
                return translated == 'context.types.' + typeName ? typeName : translated;
            }
        }
    },
    methods: {
        isContextSelected(ID) {
            return this.selectedContextIDs.includes(String(ID));
        },
        setContextSelected(ID, checked) {
            this.selectedContextIDs = updateContextSelection(
                this.selectedContextIDs,
                ID,
                checked,
            );
        },
        setCurrentPageSelected(checked) {
            let selectedIDs = this.selectedContextIDs;
            for (const context of this.items) {
                selectedIDs = updateContextSelection(
                    selectedIDs,
                    context.ID,
                    checked,
                );
            }
            this.selectedContextIDs = selectedIDs;
        },
        clearContextSelection() {
            this.selectedContextIDs = [];
        },
        async fetchList(pageIndex = 1) {
            const requestSequence = ++this.contextFetchSequence;
            this.listLoading = true;
            this.loadError = false;
            const usesLocalFacetPagination = Boolean(this.filter) ||
                                             this.selectedTypes.length > 0 ||
                                             this.selectedHosts.length > 0;
            const params = {
                filter: this.filter,
                pageIndex: pageIndex,
                pageSize: this.pageSize
            };

            try {
                if (usesLocalFacetPagination)
                {
                    const response = await this.fetchContextPages(this.filter);
                    if (requestSequence != this.contextFetchSequence)
                        return;
                    const responseItems = response.items;
                    this.facetResultsMayBeIncomplete = response.truncated;
                    this.mergeFacetOptions(responseItems);
                    const filteredItems = responseItems.filter(item => this.matchesFacetFilters(item));
                    const startIndex = (pageIndex - 1) * this.pageSize;
                    this.items = filteredItems.slice(startIndex, startIndex + this.pageSize);
                    this.pagination = {
                        itemCount: filteredItems.length,
                        pageIndex: pageIndex
                    };
                    this.loadError = false;
                }
                else
                {
                    const response = await axios.get('/api/context/view', {params: params});
                    if (requestSequence != this.contextFetchSequence)
                        return;
                    const responseItems = response.data.items || [];
                    this.facetResultsMayBeIncomplete = false;
                    this.mergeFacetOptions(responseItems);
                    this.items = responseItems;
                    this.pagination = response.data.pagination;
                    this.loadError = false;
                }
                this.pageIndex = pageIndex;
            } catch (error) {
                if (requestSequence == this.contextFetchSequence)
                {
                    this.items = [];
                    this.pagination = {itemCount: 0, pageIndex: pageIndex};
                    this.facetResultsMayBeIncomplete = false;
                    this.loadError = true;
                    this.pageIndex = pageIndex;
                }
                console.error('Error fetching contexts:', error);
            } finally {
                if (requestSequence === this.contextFetchSequence) this.listLoading = false;
            }
        },
        onFacetToggle(event) {
            if (event.target.open && !this.facetsLoaded && !this.facetsLoading) this.loadFacetOptions();
        },
        async loadFacetOptions() {
            if (this.facetsLoading) return;
            this.facetsLoading = true;
            this.facetsError = false;
            try {
                const response = await this.fetchContextPages('');
                if (this.disposed) return;
                this.mergeFacetOptions(response.items);
                this.facetOptionsIncomplete = response.truncated;
                this.facetsLoaded = true;
            } catch (error) {
                if (this.disposed) return;
                this.facetsError = true;
                console.error('Error loading context filter options:', error);
            } finally {
                if (!this.disposed) this.facetsLoading = false;
            }
        },
        async fetchContextPages(filter) {
            const collectedItems = [];
            let truncated = false;
            for (let pageIndex = 1; pageIndex <= this.contextFilterFetchPageLimit; pageIndex++)
            {
                const response = await axios.get('/api/context/view', {
                    params: {
                        filter: filter,
                        pageIndex: pageIndex,
                        pageSize: this.pageSize
                    }
                });
                const items = response.data.items || [];
                collectedItems.push(...items);
                const itemCount = response.data.pagination && response.data.pagination.itemCount;
                if (items.length < this.pageSize)
                    break;
                if (itemCount && collectedItems.length >= itemCount)
                    break;
                if (pageIndex == this.contextFilterFetchPageLimit)
                    truncated = true;
            }
            return {items: collectedItems, truncated: truncated};
        },
        mergeFacetOptions(items) {
            const types = new Set(this.contextTypeOptions);
            const hosts = new Map(this.hostOptions.map(host => [this.normalizedHost(host), host]));
            items.forEach(item => {
                if (item.type)
                    types.add(item.type);
                if (item.host)
                {
                    const displayHost = this.displayedHostName(item.host);
                    hosts.set(this.normalizedHost(displayHost), displayHost);
                }
            });
            this.contextTypeOptions = Array.from(types);
            this.hostOptions = Array.from(hosts.values()).sort((a, b) => a.localeCompare(b));
        },
        matchesFacetFilters(context) {
            const typeMatches = this.selectedTypes.length == 0 ||
                                this.selectedTypes.includes(context.type);
            const selectedHostKeys = this.selectedHosts.map(host => this.normalizedHost(host));
            const hostMatches = this.selectedHosts.length == 0 ||
                                selectedHostKeys.includes(this.normalizedHost(context.host));
            return typeMatches && hostMatches;
        },
        normalizedHost(hostName) {
            return (hostName || '').trim().toLowerCase();
        },
        displayedHostName(hostName) {
            const normalized = this.normalizedHost(hostName);
            if (normalized == 'e. coli')
                return 'E. coli';
            return hostName;
        },
        async toggleTypeFilter(typeName) {
            this.toggleValue(this.selectedTypes, typeName);
            await this.search();
        },
        async toggleHostFilter(hostName) {
            this.toggleValue(this.selectedHosts, hostName);
            await this.search();
        },
        toggleValue(collection, value) {
            const index = collection.indexOf(value);
            if (index >= 0)
                collection.splice(index, 1);
            else
                collection.push(value);
        },
        async clearFilters() {
            if (this.searchBar)
            {
                this.searchBar.selectedField = 'name';
                this.searchBar.searchText = '';
                this.searchBar.validateInput();
            }
            this.selectedTypes = [];
            this.selectedHosts = [];
            this.filter = '';
            this.lastFilterKey = '';
            this.facetResultsMayBeIncomplete = false;
            this.pageIndex = 1;
            await this.fetchList(this.pageIndex);
        },
        async search() {
            const filter = this.getFilterString();
            const nextFilterKey = [
                filter,
                this.selectedTypes.slice().sort().join('|'),
                this.selectedHosts.slice().sort().join('|')
            ].join('::');
            if (this.lastFilterKey == nextFilterKey)
                return;

            this.filter = filter;
            this.lastFilterKey = nextFilterKey;
            this.pageIndex = 1;
            await this.fetchList(this.pageIndex);
        }
    },
    mounted() {
        this.searchBar = this.$refs.searchBar;
        this.lastFilterKey = this.activeFilterKey;
    },
    beforeUnmount() { this.disposed = true; this.contextFetchSequence += 1; }
}
</script>
