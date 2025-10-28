<script>
import axios from 'axios';
import MeasureCollectionTooltip from './MeasureCollectionTooltip.vue';

export default {
    data() {
        return {
            part: {}
        };
    },
    created() {
        this.fetchItem();
    },
    components: {
        MeasureCollectionTooltip
    },
    props: {
        ID: String
    },
    methods: {
        async fetchItem(ID = null) {
          if (!ID)
              ID = this.$props['ID'];
          try {
              const response = await axios.get('/api/part/detail/' + ID);
              this.part = response.data;
          } catch (error) {
              console.error('Error fetching part:', error);
          }
        }
    }
};
</script>

<template>
<div>
    <div class="title-component">
        <h3>
            <span>Part: </span>
            <span class="title-itemName">{{ part.name }}</span>
        </h3>
    </div>
    <ul class="list-detail">
        <li>
            <span>ID: </span>
            <span>{{ part.ID }}</span>
        </li>
        <li>
            <span>Type: </span>
            <span>{{ part.functionality }}</span>
        </li>
        <li>
            <span>Sequence: </span>
            <div>
                <span class="sequence">
                <span v-for="(character, index) in part.sequence" 
                      :class="{'sequence-nonInsert': 
                               index < part.insertStart || 
                               index >= part.insertStop}">{{ character }}</span>
                </span>
            </div>
        </li>
        <li>
            <ul class="list-property">
                <li v-for="(propertyCollection, propertyName) in part.properties" :key="propertyName">
                <div v-if="propertyCollection.length > 0">
                    <h4>
                        <span>Property </span>
                        <span class="title-itemName">{{ propertyName }}</span>
                        <span> :</span>
                    </h4>
                    <table class="table-measure">
                    <thead>
                        <tr>
                            <th>Quantity</th>
                            <th>Value</th>
                            <th>Unit</th>
                            <th>Ref. part</th>
                            <th>Condition</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="property in propertyCollection">
                            <td>{{ property.measure.name }}</td>
                            <td>{{ property.measure.value }}</td>
                            <td>{{ property.measure.unit }}</td>
                            <td>
                                <RouterLink v-if="property.referenceID" :to="{name: 'part'}" @click="fetchItem(property.referenceID)">
                                {{ property.referenceID }}
                                </RouterLink>
                            </td>
                            <td>
                                <MeasureCollectionTooltip :conditions="property.environment" />
                            </td>
                        </tr>
                    </tbody>
                    </table>
                </div>
                </li>
            </ul>
        </li>
        <li>
            <span>Reference: </span>
            <ol class="list-reference">
                <li v-for="reference in part.references">
                    <a v-if="reference.link" :href="reference.link" target="_blank">
                        <span class="reference">{{ reference.namespace }}: </span>
                        <span class="reference">{{ reference.ID }}</span>
                    </a>
                    <span v-else>
                        <span class="reference">{{ reference.namespace }}: </span>
                        <span class="reference">{{ reference.ID }}</span>
                    </span>
                </li>
            </ol>
        </li>
    </ul>
    <div>
        <button class="button-back" @click="this.$router.back()"><< Back</button>
    </div>
</div>
</template>
