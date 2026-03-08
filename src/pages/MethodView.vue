<template>
<div>
    <div class="title-component">
        <SearchBar ref="searchBar" :searchType="'method'" :defaultField="'name'" 
                   :fields="{ID: 'ID', name: 'Name', date: 'Date', author: 'Author'}" 
                   @submit="search" />
        <div>
            <RouterLink to="/upload/method">
                <button class="button-upload" @click="uploadClicked">{{ $t('method.Upload') }}</button>
            </RouterLink>
        </div>
    </div>
    
    <PaginationBar :itemCount="pagination.itemCount" :pageIndex="pageIndex" 
        :pageSize="pageSize" @changed="fetchList" />
    
    <table class="table-view">
    <thead>
        <tr>
            <th>{{ $t('method.ID') }}</th>
            <th>{{ $t('method.Name') }}</th>
            <th>{{ $t('method.Date') }}</th>
            <th>{{ $t('method.Author') }}</th>
        </tr>
    </thead>
    <tbody>
        <tr v-for="method in items" :key="method.ID">
            <td>
                <RouterLink :to="{name: 'method', params: {ID: method.ID}}">
                {{ method.ID }}
                </RouterLink>
            </td>
            <td>
                <div class="text-wrap-30em">
                    <RouterLink :to="{name: 'method', params: {ID: method.ID}}">
                    {{ method.name }}
                    </RouterLink>
                </div>
            </td>
            <td>{{ method.date }}</td>
            <td>{{ method.author }}</td>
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
            entityType: 'method',
            operatorMap: {
                ID: '=', name: '#', date: '@', author: '#'
            }
        }
    },
    mounted() {
        this.searchBar = this.$refs.searchBar;
    }
}
</script>
