<template>
<div class="list-page object-catalog" :aria-busy="listLoading">
    <section class="list-headerCard">
        <PageHeader :title="$t('experiment.Experiment')" :eyebrow="$t('navigation.Experiments')">
            <p v-if="!listLoading && !loadError" class="list-summary">{{ $t('searchBar.List summary', { count: pagination.itemCount, shown: currentItemCount }) }}</p>
        </PageHeader>
        <div class="list-toolbar">
            <div class="list-toolbarPrimary">
                <button type="button" class="catalog-condition-toggle" :aria-expanded="environmentFilterEnabled" aria-controls="experiment-condition-filters"
                    @click="toggleEnvironmentFilter">
                    <IconFilter aria-hidden="true" />{{ catalogCopy.conditions }}
                </button>
                <SearchBar ref="searchBar" :searchType="'experiment'" :defaultField="'name'" 
                    :fields="{ID: 'ID', name: 'Name', date: 'Date', author: 'Author', 
                              contextID: 'Context ID', partID: 'Part ID'}" 
                    :allowEmpty="true" @submit="search" />
            </div>
            <div class="list-toolbarAction">
                <RouterLink class="gpcs-button" to="/upload/experiment" @click.capture="uploadClicked">
                    {{ $t('experiment.Upload') }}
                </RouterLink>
            </div>
        </div>
        <div id="experiment-condition-filters" v-show="environmentFilterEnabled" class="list-filtersPanel">
            <AdvancedFilter ref="advancedFilter" 
                :fieldCustomizable="true" 
                :fieldNamePlaceholder="$t('experiment.Enter a condition name')" 
                @submit="search" />
        </div>
    </section>

    <section
        v-if="selectedExperimentIDs.length > 0"
        class="part-selectionBar">
        <div class="part-selectionBar-summary">
            <strong>
                {{ $t('experimentSelectionExport.Selected count', {
                    count: selectedExperimentIDs.length,
                }) }}
            </strong>
            <button type="button" @click="clearExperimentSelection">
                {{ $t('experimentSelectionExport.Clear selection') }}
            </button>
        </div>
        <ExperimentSelectionExport
            :rootExperimentIDs="selectedExperimentIDs" />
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
                    <th class="experiment-selectionHeader">
                        <label class="part-selectionToggle">
                            <input
                                type="checkbox"
                                :checked="allCurrentPageSelected"
                                @change="setCurrentPageSelected(
                                    $event.target.checked,
                                )" />
                            <span class="sr-only">
                                {{ $t(
                                    'experimentSelectionExport.Select current page',
                                ) }}
                            </span>
                        </label>
                    </th>
                    <th scope="col">{{ $t('experiment.ID') }}</th>
                    <th scope="col">{{ $t('experiment.Name') }}</th>
                    <th scope="col">{{ $t('experiment.Date') }}</th>
                    <th scope="col">{{ $t('experiment.Author') }}</th>
                    <th scope="col">{{ $t('experiment.RecordCount') }}</th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="experiment in items" :key="experiment.ID"
                    :class="{
                        'experiment-selectionRow-selected':
                            isExperimentSelected(experiment.ID),
                    }">
                    <td>
                        <label class="part-selectionToggle">
                            <input
                                type="checkbox"
                                :checked="isExperimentSelected(experiment.ID)"
                                @change="setExperimentSelected(
                                    experiment.ID,
                                    $event.target.checked,
                                )" />
                            <span class="sr-only">
                                {{ $t(
                                    'experimentSelectionExport.Select Experiment',
                                    { name: experiment.name },
                                ) }}
                            </span>
                        </label>
                    </td>
                    <td>
                        <RouterLink :to="{name: 'experiment', params: {ID: experiment.ID}}">
                        {{ experiment.ID }}
                        </RouterLink>
                    </td>
                    <td>
                        <RouterLink :to="{name: 'experiment', params: {ID: experiment.ID}}">
                        {{ experiment.name }}
                        </RouterLink>
                    </td>
                    <td>{{ experiment.date }}</td>
                    <td>{{ experiment.author }}</td>
                    <td>{{ experiment.recordCount }}</td>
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
import AdvancedFilter from '@/components/AdvancedFilter.vue';
import BaseView from './BaseView.vue';
import ExperimentSelectionExport
    from '@/components/ExperimentSelectionExport.vue';
import IconFilter from '@/components/icons/IconFilter.vue';
import PaginationBar from '@/components/PaginationBar.vue';
import SearchBar from '@/components/SearchBar.vue';
import {
    updateExperimentSelection,
} from '@/utils/gpcsExperimentExportSelection.js';

import '@/assets/ExperimentSelectionExport.css';
import '@/assets/PartSelectionExport.css';

export default {
    extends: BaseView,
    components: {
        AdvancedFilter,
        ExperimentSelectionExport,
        IconFilter,
        PaginationBar,
        SearchBar
    },
    data() {
        return {
            entityType: 'experiment',
            entityLabelKey: 'navigation.Experiments',
            environmentFilterEnabled: false,
            selectedExperimentIDs: [],
            operatorMap: {
                ID: '=', name: '#', date: '@', author: '#', 
                contextID: '@', partID: '@'
            }
        };
    },
    computed: {
        allCurrentPageSelected() {
            return this.items.length > 0 &&
                this.items.every(experiment =>
                    this.isExperimentSelected(experiment.ID));
        },
    },
    methods: {
        isExperimentSelected(ID) {
            return this.selectedExperimentIDs.includes(String(ID));
        },
        setExperimentSelected(ID, checked) {
            this.selectedExperimentIDs = updateExperimentSelection(
                this.selectedExperimentIDs,
                ID,
                checked,
            );
        },
        setCurrentPageSelected(checked) {
            let selectedIDs = this.selectedExperimentIDs;
            for (const experiment of this.items) {
                selectedIDs = updateExperimentSelection(
                    selectedIDs,
                    experiment.ID,
                    checked,
                );
            }
            this.selectedExperimentIDs = selectedIDs;
        },
        clearExperimentSelection() {
            this.selectedExperimentIDs = [];
        },
        async search() {
            let filter = this.getFilterString();
            let environmentFilter = '';
            if (this.environmentFilterEnabled)
                environmentFilter = this.$refs.advancedFilter.buildFilter();
            if (this.filter == filter && 
                this.extraParameters['environmentFilter'] == environmentFilter)
                return;
            
            this.filter = filter;
            this.extraParameters['environmentFilter'] = environmentFilter;
            this.pageIndex = 1;
            await this.fetchList(this.pageIndex);
        },
        toggleEnvironmentFilter() {
            this.environmentFilterEnabled = !this.environmentFilterEnabled;
            this.search();
        },
    },
    mounted() {
        this.searchBar = this.$refs.searchBar;
    },
}
</script>
