<template>
<div>
    <div class="title-component">
        <h2>Part List</h2>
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
  </div>
</template>

<script>
import axios from 'axios';

export default {
  data() {
    return {
      parts: []
    };
  },
  created() {
    this.fetchParts();
  },
  methods: {
    async fetchParts() {
      try {
        const response = await axios.get('/api/part/view');
        this.parts = response.data;
      } catch (error) {
        console.error('Error fetching parts:', error);
      }
    }
  }
};
</script>
