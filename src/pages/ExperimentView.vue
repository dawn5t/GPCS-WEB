<template>
<div>
    <div class="title-component">
        <SearchBar ref="searchBar" :searchType="'experiments'" :defaultField="'name'" 
                   :fields="{ID: 'ID', name: 'Name', date: 'Date', author: 'Author', 
                             contextID: 'Context ID', partID: 'Part ID'}" 
                   @submit="search" />
        <div>
            <RouterLink to="/upload/experiment">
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
            <th>Date</th>
            <th>Author</th>
            <th>Records</th>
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
            entityType: 'experiment',
            operatorMap: {
                ID: '=', name: '#', date: '@', author: '#', 
                contextID: '@', partID: '@'
            }
        }
    }
}
</script>
