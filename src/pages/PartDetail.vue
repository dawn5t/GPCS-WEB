<script>
import axios from 'axios';
import MeasureCollectionTooltip from '/src/components/MeasureCollectionTooltip.vue';
import CalibrationPreview from '@/components/CalibrationPreview.vue';
import PartPreview from '/src/components/PartPreview.vue';
import ReferenceList from '/src/components/ReferenceList.vue';
import PropertyExport from '@/components/PropertyExport.vue';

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
        CalibrationPreview, 
        PartPreview, 
        ReferenceList,
        PropertyExport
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
        },
        urlPrefix() {
            return window.location.origin;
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
        selectedProperties() {
            let selectedProperties = Array();
            const properties = this.part.properties;
            if (!properties)
                return selectedProperties;
            for (let name in properties)
            {
                for (let property of properties[name])
                {
                    if (property.selected)
                        selectedProperties.push(property)
                }
            }
            return selectedProperties;
        },
        showCalibrationPreview(event, ID) {
            const preview = this.$refs.calibrationPreview;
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
        },
        onPropertySelectionChanged(event, propertyName) {
            if (!this.part || !this.part.properties)
                return;
            for (let name in this.part.properties)
            {
                if (name == propertyName)
                {
                    for (let property of this.part.properties[name])
                        property.selected = event.target.checked;
                }
            }
        }
    },
    mounted() {
        this.$router.beforeEach((to, from) => {
            if (this.part && to.name == 'part' && 
                to.params['ID'] != this.part.ID)
                this.fetchItem(to.params['ID']);
        })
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
                            <th>{{ $t('part.properties.Calibration') }}</th>
                            <th>{{ $t('part.properties.Condition') }}</th>
                            <th>
                                <input type="checkbox" class="input-checkbox" 
                                    @change="onPropertySelectionChanged($event, propertyName)" />
                            </th>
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
                                <a v-if="property.calibrationID" href="#" 
                                    @mouseover="showCalibrationPreview($event, property.calibrationID)"
                                    @mouseleave="this.$refs.calibrationPreview.blur()">
                                    {{ property.calibrationID }}
                                </a>
                            </td>
                            <td>
                                <MeasureCollectionTooltip :conditions="property.environment" />
                            </td>
                            <td>
                                <input type="checkbox" class="input-checkbox" v-model="property.selected" />
                            </td>
                        </tr>
                    </tbody>
                    </table>
                </div>
                </li>
            </ul>
            <CalibrationPreview ref="calibrationPreview" />
            <PartPreview ref="partPreview" />
            <div>
                <span>{{ $t('part.properties.Operation for the selected properties:') }}</span>
                <span>
                    <PropertyExport :ID="part.ID" :properties="selectedProperties()" 
                        :urlPrefix="urlPrefix" />
                </span>
            </div>
        </li>
        <li>
            <span>{{ $t('part.Reference') }}: </span>
            <ReferenceList :references="part.references" />
        </li>
    </ul>
    <div class="buttonGroup">
        <button @click="this.$router.back()">
            << {{ $t('navigation.Back') }}
        </button>
        <button @click="this.$router.push({name: 'partUpdate', 
                                           params: { ID: this.ID }})">
            {{ $t('navigation.Edit') }}
        </button>
        <button @click="this.$router.push({name: 'calibrate', 
                                           params: { partID: this.ID }})">
            {{ $t('navigation.Calibrate') }}
        </button>
    </div>
</div>
</template>
