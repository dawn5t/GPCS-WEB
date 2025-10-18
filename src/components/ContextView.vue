<template>
<div>
    <div class="title-component">
        <h2>Context List</h2>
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
</div>
</template>

<script>
import axios from 'axios';

export default {
  data() {
    return {
      contexts: []
    };
  },
  created() {
    this.fetchList();
  },
  methods: {
    async fetchList() {
      try {
        const response = await axios.get('/api/context/view');
        this.contexts = response.data;
      } catch (error) {
        console.error('Error fetching parts:', error);
      }
    }
  }
};
</script>
