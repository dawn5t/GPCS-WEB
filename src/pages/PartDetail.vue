<script>
import axios from 'axios';
import MeasureCollectionTooltip from '/src/components/MeasureCollectionTooltip.vue';
import CalibrationPreview from '@/components/CalibrationPreview.vue';
import PartPreview from '/src/components/PartPreview.vue';
import PartRelationships from '@/components/PartRelationships.vue';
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
        PropertyExport,
        PartRelationships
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
        },
        selectedPropertyCount() {
            return this.selectedProperties().length;
        },
        totalPropertyCount() {
            const properties = this.part.properties;
            if (!properties)
                return 0;
            let count = 0;
            for (const name in properties)
                count += properties[name].length;
            return count;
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
    watch: {
        ID(newVal, oldVal) {
            if (newVal && newVal !== oldVal)
                this.fetchItem(newVal);
        }
    }
};
</script>

<template>
<div class="detail-page">
    <section class="detail-hero">
        <div class="detail-heroMain">
            <p class="detail-eyebrow">{{ $t('navigation.Parts') }}</p>
            <h2>{{ part.name }}</h2>
            <div class="detail-meta">
                <span class="detail-chip">{{ $t('part.ID') }}: {{ part.ID }}</span>
                <span class="detail-chip">{{ $t('part.Functionality') }}: {{ displayedPartType(part.functionality) }}</span>
                <span class="detail-chip">{{ $t('part.Property') }}: {{ selectedPropertyCount }}/{{ totalPropertyCount }}</span>
            </div>
        </div>
    </section>

    <section class="detail-section">
        <h3>{{ $t('part.Sequence') }}</h3>
        <div class="detail-sectionBody detail-sequenceCard">
            <span class="sequence">
            <span v-for="(character, index) in part.sequence" 
                  :class="{'sequence-nonInsert': 
                           index < part.insertStart || 
                           index >= part.insertStop}">{{ character }}</span>
            </span>
        </div>
    </section>

    <section class="detail-section">
        <div class="detail-sectionHeader">
            <h3>{{ $t('part.Property') }}</h3>
            <div class="detail-sideSummary">
                <span class="detail-sideLabel">{{ $t('part.properties.Operation for the selected properties:') }}</span>
                <div class="detail-exportAction">
                    <PropertyExport :ID="part.ID" :properties="selectedProperties()" 
                        :urlPrefix="urlPrefix" />
                </div>
            </div>
        </div>
        <div class="detail-sectionBody">
            <ul class="list-property">
                <li v-for="(propertyCollection, propertyName) in part.properties" :key="propertyName">
                <section v-if="propertyCollection.length > 0" class="detail-propertyGroup">
                    <div class="detail-propertyHeader">
                        <h4>
                            <span>{{ $t('part.Property') }}&nbsp;</span>
                            <span class="title-itemName">{{ propertyName }}</span>
                        </h4>
                        <label class="detail-propertyToggle">
                            <input type="checkbox" class="input-checkbox" 
                                @change="onPropertySelectionChanged($event, propertyName)" />
                            <span>{{ $t('referenceList.Select all') }}</span>
                        </label>
                    </div>
                    <div class="table-scroll">
                        <table class="table-measure">
                        <thead>
                            <tr>
                                <th>{{ $t('part.properties.Quantity') }}</th>
                                <th>{{ $t('part.properties.Value') }}</th>
                                <th>{{ $t('part.properties.Unit') }}</th>
                                <th>{{ $t('part.properties.Ref part') }}</th>
                                <th>{{ $t('part.properties.Calibration') }}</th>
                                <th>{{ $t('part.properties.Condition') }}</th>
                                <th>{{ $t('referenceList.Edit') }}</th>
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
                </section>
                </li>
            </ul>
            <CalibrationPreview ref="calibrationPreview" />
            <PartPreview ref="partPreview" />
        </div>
    </section>

    <section class="detail-section">
        <h3>{{ $t('part.Reference') }}</h3>
        <div class="detail-sectionBody">
            <ReferenceList :references="part.references" />
        </div>
    </section>

    <PartRelationships
        :ID="ID"
        :part="part" />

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
