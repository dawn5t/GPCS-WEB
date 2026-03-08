<template>
<div>
    <div class="title-component">
        <SearchBar ref="searchBar" :searchType="'experiment'" :defaultField="'name'" 
                   :fields="{ID: 'ID', name: 'Name', date: 'Date', author: 'Author', 
                             contextID: 'Context ID', partID: 'Part ID'}" 
                   @submit="search" />
        <div>
            <RouterLink to="/upload/experiment">
                <button class="button-upload" @click="uploadClicked">{{ $t('experiment.Upload') }}</button>
            </RouterLink>
        </div>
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
import BaseView from './BaseView.vue';
import PaginationBar from '@/components/PaginationBar.vue';
import SearchBar from '/src/components/SearchBar.vue';

export default {
    extends: BaseView,
    components: {
        PaginationBar,
        SearchBar
    },
    data() {
        return {
            entityType: 'experiment',
            operatorMap: {
                ID: '=', name: '#', date: '@', author: '#', 
                contextID: '@', partID: '@'
            }
        }
    },
    mounted() {
        this.searchBar = this.$refs.searchBar;
    }
}
</script>
