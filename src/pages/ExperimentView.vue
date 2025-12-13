<template>
<div>
    <div class="title-component">
        <SearchBar ref="searchBar" :searchType="'experiments'" :defaultField="'name'" 
                   :fields="{ID: 'ID', name: 'Name', date: 'Date', 
                             author: 'Author'}" @submit="search" />
        <div>
            <RouterLink to="/upload/experiment">
                <button class="button-upload">Upload</button>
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
import SearchBar from '/src/components/SearchBar.vue';

export default {
  data() {
    return {
      filter: '',
      experiments: [], 
      pagination: {itemCount: 0, pageIndex: 1}, 
      pageIndex: 1,
      pageSize: 100
    };
  },
  components: {
      SearchBar
  },
  created() {
    this.fetchList();
  },
  methods: {
    async fetchList(pageIndex = 1) {
      try {
        const response = await axios.get('/api/experiment/view', 
                                         {params: {filter: this.filter, 
                                                   pageIndex: pageIndex, 
                                                   pageSize: this.pageSize}});
        this.experiments = response.data.experiments;
        this.pagination = response.data.pagination;
        this.pageIndex = pageIndex;
      } catch (error) {
        console.error('Error fetching parts:', error);
      }
    },
    async search() {
        const searchBar = this.$refs.searchBar;
        this.filter = searchBar.selectedField + 
                      (searchBar.selectedField == 'ID' ? '=' : '#') + 
                      searchBar.searchText;
        await this.fetchList(this.pageIndex);
    }
  }
};
</script>
