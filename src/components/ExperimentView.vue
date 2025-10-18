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
    this.fetchList();
  },
  methods: {
    async fetchList() {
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
