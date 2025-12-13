<template>
<div>
    <div class="title-component">
        <SearchBar ref="searchBar" :searchType="'parts'" :defaultField="'name'" 
                   :fields="{ID: 'ID', name: 'Name', functionality: 'Type', 
                             sequence: 'Sequence'}" @submit="search" />
        <div>
            <RouterLink to="/upload/part">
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
            <td>
                <span class="sequence sequence-list">
                    <span>{{ part.sequence.substring(0, 80) }}</span>
                    <RouterLink v-if="part.sequence.length > 80" 
                                :to="{name: 'part', params: {ID: part.ID}}" 
                                title="View more">...</RouterLink>
                </span>
            </td>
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
      parts: [], 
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
        const response = await axios.get('/api/part/view', 
                                         {params: {filter: this.filter, 
                                                   pageIndex: pageIndex, 
                                                   pageSize: this.pageSize}});
        this.parts = response.data.parts;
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
