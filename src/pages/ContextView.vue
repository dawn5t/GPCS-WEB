<template>
<div>
    <div class="title-component">
        <SearchBar ref="searchBar" :searchType="'context'" :defaultField="'name'" 
                   :fields="{ID: 'ID', name: 'Name', contextType: 'Type', 
                             host: 'Host'}" @submit="search" />
        <div>
            <RouterLink to="/upload/context">
                <button class="button-upload" @click="uploadClicked">{{ $t('context.Upload') }}</button>
            </RouterLink>
        </div>
    </div>
    
    <div class="navigation-page">
        <VueAwesomePaginate v-if="pagination.itemCount > pageSize" 
            :total-items="pagination.itemCount" :items-per-page="pageSize" 
            v-model="pagination.pageIndex" 
            @click="fetchList" />
    </div>
    
    <table class="table-view">
    <thead>
        <tr>
            <th>{{ $t('context.ID') }}</th>
            <th>{{ $t('context.Name') }}</th>
            <th>{{ $t('context.Type') }}</th>
            <th>{{ $t('context.Host') }}</th>
        </tr>
    </thead>
    <tbody>
        <tr v-for="context in items" :key="context.ID">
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
    
    <div class="navigation-page">
        <VueAwesomePaginate v-if="pagination.itemCount > pageSize" 
            :total-items="pagination.itemCount" :items-per-page="pageSize" 
            v-model="pagination.pageIndex" 
            @click="fetchList" />
    </div>
</div>
</template>

<script>
import BaseView from './BaseView.vue';

export default {
    extends: BaseView,
    data() {
        return {
            entityType: 'context',
            operatorMap: {
                ID: '=', name: '#', contextType: '#', host: '#'
            }
        }
    }
}
</script>
