<template>
<div>
    <div class="title-component">
        <h2>Experiment List</h2>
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
        <tr v-for="experiment in experiments" :key="experiment.ID">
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
import axios from 'axios';

export default {
  data() {
    return {
      experiments: [], 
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
        const response = await axios.get('/api/experiment/view', 
                                         {params: {pageIndex: pageIndex, 
                                                   pageSize: this.pageSize}});
        this.experiments = response.data.experiments;
        this.pagination = response.data.pagination;
      } catch (error) {
        console.error('Error fetching parts:', error);
      }
    }
  }
};
</script>
