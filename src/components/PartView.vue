<template>
<div>
    <div class="title-component">
        <h2>Part List</h2>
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
            <th>Sequence</th>
        </tr>
    </thead>
    <tbody>
        <tr v-for="part in parts" :key="part.ID">
            <td>
                <RouterLink :to="{name: 'part', params: {ID: part.ID}}">
                {{ part.ID }}
                </RouterLink>
            </td>
            <td>
                <RouterLink :to="{name: 'part', params: {ID: part.ID}}">
                {{ part.name }}
                </RouterLink>
            </td>
            <td>{{ part.functionality }}</td>
            <td><span class="sequence sequence-list">{{ part.sequence }}</span></td>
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
      parts: [], 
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
        const response = await axios.get('/api/part/view', 
                                         {params: {pageIndex: pageIndex, 
                                                   pageSize: this.pageSize}});
        this.parts = response.data.parts;
        this.pagination = response.data.pagination;
      } catch (error) {
        console.error('Error fetching parts:', error);
      }
    }
  }
};
</script>
