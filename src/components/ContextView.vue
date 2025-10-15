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
            <td>{{ context.ID }}</td>
            <td>{{ context.name }}</td>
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
    this.fetchParts();
  },
  methods: {
    async fetchParts() {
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
