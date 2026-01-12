<template>
<div>
    <div class="title-component">
        <SearchBar ref="searchBar" :searchType="'contexts'" :defaultField="'name'" 
                   :fields="{ID: 'ID', name: 'Name', contextType: 'Type', 
                             host: 'Host'}" @submit="search" />
        <div>
            <RouterLink to="/upload/context">
                <button class="button-upload" @click="uploadClicked">Upload</button>
            </RouterLink>
        </div>
    </div>
    
    <div class="navigation-page">
        <VueAwesomePaginate :total-items="pagination.itemCount" 
         :items-per-page="pageSize" v-model="pagination.pageIndex" 
         @click="fetchList" />
    </div>
    
    <table>
    <thead>
        <tr>
            <th>ID</th>
            <th>Name</th>
            <th>Type</th>
            <th>Host</th>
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
        <VueAwesomePaginate :total-items="pagination.itemCount" 
         :items-per-page="pageSize" v-model="pagination.pageIndex" 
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
