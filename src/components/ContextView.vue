<template>
<div>
    <div class="title-component">
        <h2>Context List</h2>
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
        <tr v-for="context in contexts" :key="context.ID">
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
import axios from 'axios';

export default {
  data() {
    return {
      contexts: [], 
      pagination: {itemCount: 0, pageIndex: 1}, 
      pageSize: 100
    };
  },
  created() {
    this.fetchList();
  },
  methods: {
    async fetchList(pageIndex = 1) {
      try {
        const response = await axios.get('/api/context/view', 
                                         {params: {pageIndex: pageIndex, 
                                                   pageSize: this.pageSize}});
        this.contexts = response.data.contexts;
        this.pagination = response.data.pagination;
      } catch (error) {
        console.error('Error fetching parts:', error);
      }
    }
  }
};
</script>
