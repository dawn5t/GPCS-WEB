<template>
<div class="list-page">
    <section class="list-headerCard">
        <div class="list-headerIntro">
            <p class="list-eyebrow">{{ $t('navigation.Experiments') }}</p>
            <h2>{{ $t('experiment.Experiment') }}</h2>
            <p class="list-summary">
                {{ $t('searchBar.List summary', { count: pagination.itemCount, shown: currentItemCount }) }}
            </p>
        </div>
        <div class="list-toolbar">
            <div class="list-toolbarPrimary">
                <div class="button-filter" 
                    :class="environmentFilterEnabled ? 'button-filter-enabled' : ''"
                    @click="toggleEnvironmentFilter">
                    <IconFilter />
                </div>
                <SearchBar ref="searchBar" :searchType="'experiment'" :defaultField="'name'" 
                    :fields="{ID: 'ID', name: 'Name', date: 'Date', author: 'Author', 
                              contextID: 'Context ID', partID: 'Part ID'}" 
                    :allowEmpty="true" @submit="search" />
            </div>
            <div class="list-toolbarAction">
                <RouterLink to="/upload/experiment">
                    <button class="button-upload" @click="uploadClicked">
                        {{ $t('experiment.Upload') }}
                    </button>
                </RouterLink>
            </div>
        </div>
        <div v-show="environmentFilterEnabled" class="list-filtersPanel">
            <AdvancedFilter ref="advancedFilter" 
                :fieldCustomizable="true" 
                :fieldNamePlaceholder="$t('experiment.Enter a condition name')" 
                @submit="search" />
        </div>
    </section>

    <PaginationBar :itemCount="pagination.itemCount" :pageIndex="pageIndex" 
        :pageSize="pageSize" @changed="fetchList" />

    <section class="list-tableSection">
        <div v-if="loadError" class="list-errorNotice">
            {{ $t('searchBar.Failed to load results') }}
        </div>
        <div v-else-if="hasItems" class="table-scroll">
            <table class="table-view">
            <thead>
                <tr>
                    <th>{{ $t('experiment.ID') }}</th>
                    <th>{{ $t('experiment.Name') }}</th>
                    <th>{{ $t('experiment.Date') }}</th>
                    <th>{{ $t('experiment.Author') }}</th>
                    <th>{{ $t('experiment.RecordCount') }}</th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="experiment in items" :key="experiment.ID">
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
            entityType: 'experiment',
            entityLabelKey: 'navigation.Experiments',
            environmentFilterEnabled: false,
            operatorMap: {
                ID: '=', name: '#', date: '@', author: '#', 
                contextID: '@', partID: '@'
            }
        }
    },
    methods: {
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
    }
}
</script>
