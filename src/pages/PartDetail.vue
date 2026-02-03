<script>
import axios from 'axios';
import MeasureCollectionTooltip from '/src/components/MeasureCollectionTooltip.vue';
import MethodPreview from '@/components/MethodPreview.vue';
import PartPreview from '/src/components/PartPreview.vue';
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
        MethodPreview, 
        PartPreview, 
        ReferenceList
    },
    props: {
        ID: String
    },
    computed: {
        displayedPartType() {
            let _this = this;
            return function(typeName) {
                if (typeName)
                    return _this.$t('part.functionalities.' + typeName);
                return '';
            }
        }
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
        },
        showMethodPreview(event, ID) {
            const preview = this.$refs.methodPreview;
            let target = event.target;
            let positionX = -20;
            let positionY = target.offsetHeight + 2;
            while (target && target != this.$refs.recordTable)
            {
                positionX += target.offsetLeft;
                positionY += target.offsetTop;
                target = target.offsetParent;
            }
            if (preview)
                preview.show(ID, positionX, positionY);
        },
        showPartPreview(event, ID) {
            const preview = this.$refs.partPreview;
            let target = event.target;
            let positionX = -20;
            let positionY = target.offsetHeight + 2;
            while (target && target != this.$refs.recordTable)
            {
                positionX += target.offsetLeft;
                positionY += target.offsetTop;
                target = target.offsetParent;
            }
            if (preview)
                preview.show(ID, positionX, positionY);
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
            <span>{{ displayedPartType(part.functionality) }}</span>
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
                        <span>{{ $t('part.Property') }}&nbsp;</span>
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
                                    :to="{name: 'part', params: {ID: property.referenceID}}" 
                                    @mouseover="showPartPreview($event, property.referenceID)"
                                    @mouseleave="this.$refs.partPreview.blur()">
                                    {{ property.referenceID }}
                                </RouterLink>
                            </td>
                            <td>
                                <RouterLink v-if="property.methodID" 
                                    :to="{name: 'method', params: {ID: property.methodID}}" 
                                    @mouseover="showMethodPreview($event, property.methodID)"
                                    @mouseleave="this.$refs.methodPreview.blur()">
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
            <MethodPreview ref="methodPreview" />
            <PartPreview ref="partPreview" />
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
