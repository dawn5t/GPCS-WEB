<template>
<div>
    <div class="title-component">
        <h2>Experiment List</h2>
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
            <td>{{ experiment.ID }}</td>
            <td>{{ experiment.name }}</td>
            <td>{{ experiment.date }}</td>
            <td>{{ experiment.author }}</td>
            <td>{{ experiment.recordCount }}</td>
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
      experiments: []
    };
  },
  created() {
    this.fetchParts();
  },
  methods: {
    async fetchParts() {
      try {
        const response = await axios.get('/api/experiment/view');
        this.experiments = response.data;
      } catch (error) {
        console.error('Error fetching parts:', error);
      }
    }
  }
};
</script>
