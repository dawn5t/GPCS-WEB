<template>
<div>
    <div class="title-component">
        <h3>{{ $t('calibration.Calibrating Part Properties') }}</h3>
    </div>
    
    <form @submit.prevent="submit">
        <div class="form-section">
            <label for="name">{{ $t('calibration.Name') }}: </label>
            <input type="text" id="name" v-model="name" required />
        </div>

        <div class="form-section">
            <label for="author">{{ $t('calibration.Author') }}: </label>
            <input type="text" id="author" v-model="author" required />
        </div>

        <div class="form-section">
            <label for="partID">{{ $t('calibration.Target part') }}: </label>
            <ComboSearch inputId="partID" v-model="currentPartID" required 
                :placeholder="$t('calibration.Search part by name')" 
                :searchPrefix="'/api/part/view'" 
                @selected="onPartSelected" />
        </div>

        <div class="form-section">
            <label for="referencePartID">
                {{ $t('calibration.Reference part') }}: 
            </label>
            <ComboSearch inputId="referencePartID" v-model="referencePartID"
                :placeholder="$t('calibration.Search part by name')" 
                :searchPrefix="'/api/part/view'"
                @selected="onReferencePartSelected" />
        </div>

        <div class="form-section">
            <label for="experimentID">
                {{ $t('calibration.Source experiments') }}: 
            </label>
            <ComboSearch inputId="experimentID" 
                :placeholder="$t('calibration.Search experiment by name')" 
                :searchPrefix="'/api/experiment/view'" required 
                @selected="onExperimentSelected" />
            <ul v-if="experiments.length > 0" class="list-selected">
                <li v-for="experiment in experiments" :key="experiment.ID">
                    <RouterLink target="_blank"
                        :to="{name: 'experiment', params: {ID: experiment.ID}}">
                        {{ experiment.ID }}: {{ experiment.name }}
                    </RouterLink>
                    <span class="list-item-spacer"></span>
                    <button class="list-item-button" type="button"
                        @click="removeExperiment(experiment.ID)">
                        {{ $t('calibration.Remove') }}
                    </button>
                </li>
            </ul>
        </div>

        <div class="form-section" v-show="experimentIDs.length > 0">
            <div>{{ $t('calibration.Source measures') }}: </div>
            <ul v-if="sourceMeasures.length > 0" class="list-selected" >
                <li v-for="(name, index) in sourceMeasures" :key="index">
                    <input type="checkbox" v-model="measureSelected[name]" 
                        :id="'measure-' + index"/>
                    <label :for="'measure-' + index">{{ name }}</label>
                </li>
            </ul>
            <div v-else class="no-measures">
                {{ $t('calibration.(No measures available)') }}
            </div>
        </div>
        
        <div class="form-section" v-if="currentPartID">
            <div for="experimentID">
                {{ $t('calibration.Target properties') }}: 
            </div>
            <div class="list-selected">
                <ul>
                    <li v-for="(name, index) in partProperties" :key="index">
                        <input type="radio" name="propertySelection" 
                            @change="onPropertySelectionChanged($event, name)" 
                            :id="'partProperty-' + index" 
                            :required="!customizingProperty" />
                        <label :for="'partProperty-' + index">{{ name }}</label>
                    </li>
                    <li>
                        <input type="radio" name="propertySelection" 
                            @change="customizingProperty=$event.target.checked" 
                            id="partProperty-customized" />
                        <label for="partProperty-customized">
                            {{ $t('calibration.Customized property') }}: 
                        </label>
                        <input type="text" v-model="customizedPropertyName" 
                            id="customizedPropertyName" 
                            :disabled="!customizingProperty" 
                            :required="customizingProperty" />
                    </li>
                </ul>
            </div>
        </div>

        <div class="buttonGroup">
            <button type="button" @click="this.$router.back()">
                << {{ $t('navigation.Back') }}
            </button>
            <button type="submit" :disabled="isSubmitting">
                {{ $t('calibration.Start calibration') }}
            </button>
        </div>
    </form>

    <div v-if="status">{{ status }}</div>
</div>
</template>

<script>
import axios from 'axios';
import ComboSearch from '@/components/ComboSearch.vue';

export default {
    components: {
        ComboSearch
    },
    props: {
        partID: [Number, String]
    },
    data() {
        return {
            name: '',
            author: '',
            currentPartID: '',
            referencePartID: '',
            experimentIDs: [],
            experiments: [],
            experimentMeasures: {},
            measureSelected: {},
            sourceMeasures: [],
            partProperties: [],
            propertySelected: {},
            customizingProperty: false,
            customizedPropertyName: '',
            isSubmitting: false,
            status: ''
        };
    },
    methods: {
        async fetchExperimentMeasures(ID) {
            try {
                const response = 
                    await axios.get('/api/experiment/viewMeasures/' + ID);
                this.experimentMeasures[ID] = response.data.names;
                this.updateExperimentMeasures();
            } catch (error) {
                console.error('Error fetching experiment measures:', error);
            }
        },
        async fetchPartProperties(ID) {
            try {
                const response = 
                    await axios.get('/api/part/viewProperties/' + ID);
                this.partProperties = response.data.names;
            } catch (error) {
                console.error('Error fetching experiment measures:', error);
            }
        },
        removeExperiment(ID) {
            for (let i=0; i<this.experimentIDs.length; i++)
            {
                if (this.experimentIDs[i] == ID)
                {
                    this.experimentIDs.splice(i, 1);
                    break;
                }
            }
            for (let i=0; i<this.experiments.length; i++)
            {
                if (this.experiments[i].ID == ID)
                {
                    this.experiments.splice(i, 1);
                    break;
                }
            }
            if (ID in this.experimentMeasures)
                delete this.experimentMeasures[ID];
            this.updateExperimentMeasures();
        },
        updateName(partID) {
            if (!this.name)
                this.name = 'Calibration for part ' + partID;
        },
        updateExperimentMeasures() {
            // Calculate unique measures across experiments
            let newMeasures = [];
            for (let ID in this.experimentMeasures)
            {
                for (let measure of this.experimentMeasures[ID])
                {
                    if (!newMeasures.includes(measure))
                        newMeasures.push(measure);
                }
            }

            // Remove invalid measures
            for (let i=0; i<this.sourceMeasures.length; i++)
            {
                if (!newMeasures.includes(this.sourceMeasures[i]))
                {
                    this.sourceMeasures.splice(i, 1);
                    i--;
                }
            }

            // Append new measures
            for (let measure of newMeasures)
            {
                if (!this.sourceMeasures.includes(measure))
                    this.sourceMeasures.push(measure);
            }
        },
        onPartSelected(part) {
            this.currentPartID = part.ID;
            this.updateName(this.currentPartID);
            this.fetchPartProperties(this.currentPartID);
        },
        onReferencePartSelected(part) {
            this.referencePartID = part.ID;
        },
        onExperimentSelected(experiment) {
            if (this.experimentIDs.includes(experiment.ID))
                return;
            this.experimentIDs.push(experiment.ID);
            this.experiments.push({
                ID: experiment.ID, 
                name: experiment.name
            });
            this.fetchExperimentMeasures(experiment.ID);
        },
        onPropertySelectionChanged(event, name) {
            const checked = event.target.checked
            this.propertySelected[name] = checked;
            this.customizingProperty = !checked;
        },
        async submit() {
            let measureNames = [];
            for (let measure of this.sourceMeasures)
            {
                if (this.measureSelected[measure])
                    measureNames.push(measure);
            }

            let propertyName = '';
            if (this.customizingProperty && this.customizedPropertyName)
                propertyName = this.customizedPropertyName.trim();
            else
            {
                for (let property of this.partProperties)
                {
                    if (this.propertySelected[property])
                    {
                        propertyName = property;
                        break;
                    }
                }
            }

            const data = {
                name: this.name,
                author: this.author,
                partID: this.currentPartID,
                referencePartID: this.referencePartID || null,
                experimentIDs: this.experimentIDs,
                measureNames: measureNames,
                propertyName: propertyName
            };
            
            this.isSubmitting = true;
            try {
                const response = 
                    await axios.post('/api/calibration/calibrate', data);
                if (response.data.message.length > 0)
                    this.status = this.$t('calibration.Error: _message_',
                                          {message: response.data.message});
                else
                    this.status = this.$t('calibration.Part calibrated successfully');
            } catch (error) {
                console.error('Error submitting data:', error);
                this.status = this.$t('calibration.Failed to launch calibration');
            }
            this.isSubmitting = false;

            if (this.status)
                alert(this.status);
        }
    },
    mounted() {
        const currentPartID = parseInt(this.$props['partID']);
        if (!Number.isNaN(currentPartID))
        {
            this.currentPartID = currentPartID;
            this.fetchPartProperties(currentPartID);
            this.updateName(currentPartID);
        }
    }
};
</script>
