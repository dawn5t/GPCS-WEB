<template>
<div>
    <div class="title-component">
        <SearchBar ref="searchBar" :searchType="'contexts'" :defaultField="'name'" 
                   :fields="{ID: 'ID', name: 'Name', contextType: 'Type', 
                             host: 'Host'}" @submit="search" />
        <div>
            <RouterLink to="/upload/context">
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
import SearchBar from '/src/components/SearchBar.vue';

export default {
  data() {
    return {
      filter: '',
      contexts: [], 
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
        const response = await axios.get('/api/context/view', 
                                         {params: {filter: this.filter, 
                                                   pageIndex: pageIndex, 
                                                   pageSize: this.pageSize}});
        this.contexts = response.data.contexts;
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
