<script>
import axios from 'axios';

export default {
    data() {
        return {
            experiment: {}
        };
    },
    created() {
        this.fetchList();
    },
    props: {
        ID: String
    },
    methods: {
        async fetchList() {
          try {
              const response = await axios.get('/api/experiment/detail/' + 
                                               this.$props['ID']);
              this.experiment = response.data;
          } catch (error) {
              console.error('Error fetching experiment:', error);
          }
        }
    }
};
</script>

<template>
<div>
    <div class="title-component">
        <h3>
            <span>Experiment: </span>
            <span class="title-itemName">{{ experiment.name }}</span>
        </h3>
    </div>
    <ul class="list-detail">
        <li>
            <span>ID: </span>
            <span>{{ experiment.ID }}</span>
        </li>
        <li>
            <span>Date: </span>
            <span>{{ experiment.date }}</span>
        </li>
        <li>
            <span>Author: </span>
            <span>{{ experiment.author }}</span>
        </li>
    </ul>
    <div>
        <div>Records:</div>
        <table class="table-experiment-record">
        <thead>
            <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Value</th>
                <th>Unit</th>
                <th>Context</th>
                <th>Part</th>
            </tr>
        </thead>
        <tbody>
            <tr v-for="record in experiment.records" :key="record.ID">
                <td>{{ record.ID }}</td>
                <td>{{ record.name }}</td>
                <td>{{ record.value }}</td>
                <td>{{ record.unit }}</td>
                <td>
                    <RouterLink v-if="record.contextID" :to="{name: 'context', params: {ID: record.contextID}}">
                    {{ record.contextID }}
                    </RouterLink>
                </td>
                <td>
                    <span v-for="(ID, index) in record.partIDs">
                        <span v-if="index">,</span>
                        <RouterLink v-if="ID" :to="{name: 'part', params: {ID: ID}}">
                        {{ ID }}
                        </RouterLink>
                    </span>
                </td>
            </tr>
        </tbody>
        </table>
    </div>
    <div>
        <button class="button-back" @click="this.$router.back()"><< Back</button>
    </div>
</div>
</template>
