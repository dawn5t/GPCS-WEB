<script>
import axios from 'axios';
import MeasureCollectionTooltip from '/src/components/MeasureCollectionTooltip.vue';
import ReferenceList from '/src/components/ReferenceList.vue';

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
        MeasureCollectionTooltip, 
        ReferenceList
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
            <span>{{ $t('part.Part') }}: </span>
            <span class="title-itemName">{{ part.name }}</span>
        </h3>
    </div>
    <ul class="list-detail">
        <li>
            <span>{{ $t('part.ID') }}: </span>
            <span>{{ part.ID }}</span>
        </li>
        <li>
            <span>{{ $t('part.Functionality') }}: </span>
            <span>{{ part.functionality }}</span>
        </li>
        <li>
            <span>{{ $t('part.Sequence') }}: </span>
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
                        <span>{{ $t('part.Property') }} </span>
                        <span class="title-itemName">{{ propertyName }}</span>
                        <span> :</span>
                    </h4>
                    <table class="table-measure">
                    <thead>
                        <tr>
                            <th>{{ $t('part.properties.Quantity') }}</th>
                            <th>{{ $t('part.properties.Value') }}</th>
                            <th>{{ $t('part.properties.Unit') }}</th>
                            <th>{{ $t('part.properties.Ref part') }}</th>
                            <th>{{ $t('part.properties.Method') }}</th>
                            <th>{{ $t('part.properties.Condition') }}</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="property in propertyCollection">
                            <td>{{ property.measure.name }}</td>
                            <td>{{ property.measure.value }}</td>
                            <td>{{ property.measure.unit }}</td>
                            <td>
                                <RouterLink v-if="property.referenceID" 
                                    :to="{name: 'part', params: {ID: property.referenceID}}">
                                    {{ property.referenceID }}
                                </RouterLink>
                            </td>
                            <td>
                                <RouterLink v-if="property.methodID" 
                                    :to="{name: 'method', params: {ID: property.methodID}}">
                                    {{ property.methodID }}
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
            <span>{{ $t('part.Reference') }}: </span>
            <ReferenceList :references="part.references" />
        </li>
    </ul>
    <div>
        <button class="button-back" @click="this.$router.back()"><< Back</button>
    </div>
</div>
</template>
