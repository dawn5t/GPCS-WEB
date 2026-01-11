<script>
import axios from 'axios';
import MeasureCollectionTooltip from '/src/components/MeasureCollectionTooltip.vue';
import ReferenceList from '/src/components/ReferenceList.vue';
import MethodView from '/src/components/MethodView.vue';

export default {
    data() {
        return {
            experiment: {}
        };
    },
    created() {
        this.fetchItem();
    },
    components: {
        MeasureCollectionTooltip, 
        MethodView, 
        ReferenceList
    },
    props: {
        ID: String
    },
    methods: {
        async fetchItem() {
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
        <li>
            <div>Global setup:</div>
            <div v-if="experiment.globalEnvironment.length > 0">
                <table class="table-measure table-measure-autoWidth">
                <thead>
                    <tr>
                        <th>Name</th>
                        <th>Value</th>
                        <th>Unit</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="measure in experiment.globalEnvironment">
                        <td>{{ measure.name }}</td>
                        <td>{{ measure.value }}</td>
                        <td>{{ measure.unit }}</td>
                    </tr>
                </tbody>
                </table>
            </div>
            <div v-else>(None)</div>
        </li>
        <li>
            <div>Records:</div>
            <table class="table-measure">
            <thead>
                <tr>
                    <th>Sample ID</th>
                    <th>Name</th>
                    <th>Value</th>
                    <th>Unit</th>
                    <th>Context</th>
                    <th>Part</th>
                    <th>Environment</th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="record in experiment.records" :key="record.ID">
                    <td>{{ record.sampleID }}</td>
                    <td>{{ record.name }}</td>
                    <td>{{ record.value }}</td>
                    <td>{{ record.unit }}</td>
                    <td>
                        <RouterLink v-if="record.contextID" 
                            :to="{name: 'context', params: {ID: record.contextID}}">
                        {{ record.contextID }}
                        </RouterLink>
                    </td>
                    <td>
                        <span v-for="(ID, index) in record.partIDs">
                            <span v-if="index">,</span>
                            <RouterLink v-if="ID" 
                                :to="{name: 'part', params: {ID: ID}}">
                            {{ ID }}
                            </RouterLink>
                        </span>
                    </td>
                    <td>
                        <MeasureCollectionTooltip :conditions="record.environment" />
                    </td>
                </tr>
            </tbody>
            </table>
        </li>
        <li>
            <div>Method: </div>
            <MethodView :method="experiment.method" />
        </li>
        <li>
            <div>Reference: </div>
            <ReferenceList :references="experiment.references" />
        </li>
    </ul>
    <div>
        <button class="button-back" @click="this.$router.back()"><< Back</button>
    </div>
</div>
</template>
