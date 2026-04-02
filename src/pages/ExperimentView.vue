<template>
<div>
    <div class="title-component">
        <div class="button-filter" 
            :class="environmentFilterEnabled ? 'button-filter-enabled' : ''"
            @click="toggleEnvironmentFilter">
            <IconFilter />
        </div>
        <SearchBar ref="searchBar" :searchType="'experiment'" :defaultField="'name'" 
            :fields="{ID: 'ID', name: 'Name', date: 'Date', author: 'Author', 
                      contextID: 'Context ID', partID: 'Part ID'}" 
            :allowEmpty="true" @submit="search" />
        <div>
            <RouterLink to="/upload/experiment">
                <button class="button-upload" @click="uploadClicked">
                    {{ $t('experiment.Upload') }}
                </button>
            </RouterLink>
        </div>
    </div>

    <div class="title-component">
        <AdvancedFilter v-show="environmentFilterEnabled" ref="advancedFilter" 
            :fieldCustomizable="true" 
            :fieldNamePlaceholder="$t('experiment.Enter a condition name')" 
            @submit="search" />
    </div>
    
    <PaginationBar :itemCount="pagination.itemCount" :pageIndex="pageIndex" 
        :pageSize="pageSize" @changed="fetchList" />
    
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
            await this.fetchList(this.pageIndex, 
                                 {environmentFilter: environmentFilter});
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
