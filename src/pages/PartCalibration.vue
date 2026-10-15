<template>
<div class="form-page calibration-page">
    <PageHeader :title="$t('calibration.Calibrating Part Properties')" :eyebrow="$t('calibration.Calibration')" />
    <p class="calibration-boundary">{{ copy.boundary }}</p>
    <form class="form-layout" novalidate @submit.prevent="submit" :aria-busy="isSubmitting">
        <div v-if="errors.length" class="calibration-errors" role="alert" tabindex="-1">
            <h2>{{ copy.correct }}</h2>
            <ul><li v-for="(error, index) in errors" :key="index"><a :href="'#'+error.id" @click.prevent="focusField(error.id)">{{ error.message }}</a></li></ul>
        </div>
        <fieldset id="calibration-options" tabindex="-1" class="calibration-fields" :disabled="isSubmitting">
            <legend class="sr-only">{{ $t('calibration.Calibration') }}</legend>
        <section class="form-section calibration-stepSection">
            <div class="calibration-stepHeader">
                <h2>{{ $t('calibration.Basic information') }}</h2>
            </div>
            <div class="calibration-grid">
                <div>
                    <label class="form-field-label" for="name">{{ $t('calibration.Name') }}</label>
                    <input type="text" id="name" v-model="name" required :aria-invalid="!!fieldError('name')" :aria-describedby="fieldError('name') ? 'name-error' : undefined" />
                    <p v-if="fieldError('name')" id="name-error" class="calibration-field-error">{{ fieldError('name') }}</p>
                </div>
                <div>
                    <label class="form-field-label" for="author">{{ $t('calibration.Author') }}</label>
                    <input type="text" id="author" v-model="author" required :aria-invalid="!!fieldError('author')" :aria-describedby="fieldError('author') ? 'author-error' : undefined" />
                    <p v-if="fieldError('author')" id="author-error" class="calibration-field-error">{{ fieldError('author') }}</p>
                </div>
            </div>
        </section>

        <section class="form-section calibration-stepSection">
            <div class="calibration-stepHeader">
                <h2>{{ $t('calibration.Select parts') }}</h2>
            </div>
            <div class="calibration-grid">
                <div>
                    <label class="form-field-label" for="partID-mask">{{ $t('calibration.Target part') }}</label>
                    <ComboSearch inputId="partID" :label="$t('calibration.Target part')" :clearSelectionOnInput="true" v-model="currentPartID" required :invalid="!!fieldError('partID')" :errorId="fieldError('partID') ? 'partID-error' : undefined"
                        :placeholder="$t('calibration.Search part by name')"
                        :searchPrefix="'/api/part/view'"
                        @selected="onPartSelected" />
                    <p v-if="fieldError('partID')" id="partID-error" class="calibration-field-error">{{ fieldError('partID') }}</p>
                </div>
                <div>
                    <label class="form-field-label" for="referencePartID-mask">
                        {{ $t('calibration.Reference part') }}
                    </label>
                    <ComboSearch inputId="referencePartID" :label="$t('calibration.Reference part')" :clearSelectionOnInput="true" v-model="referencePartID"
                        :placeholder="$t('calibration.Search part by name')"
                        :searchPrefix="'/api/part/view'"
                        @selected="onReferencePartSelected" />
                </div>
            </div>
        </section>

        <section class="form-section calibration-stepSection">
            <div class="calibration-stepHeader">
                <h2>{{ $t('calibration.Source experiments') }}</h2>
            </div>
            <label class="form-field-label" for="experimentID-mask">
                {{ $t('calibration.Source experiments') }}
            </label>
            <ComboSearch inputId="experimentID" :label="$t('calibration.Source experiments')" :invalid="!!fieldError('experimentID')" :errorId="fieldError('experimentID') ? 'experimentID-error' : undefined"
                :placeholder="$t('calibration.Search experiment by name')"
                :searchPrefix="'/api/experiment/view'" required
                @selected="onExperimentSelected" />
            <p v-if="fieldError('experimentID')" id="experimentID-error" class="calibration-field-error">{{ fieldError('experimentID') }}</p>
            <ul v-if="experiments.length > 0" class="list-selected calibration-selectionList">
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
                    <span v-if="measureRequests[String(experiment.ID)]" role="status">{{ copy.loading }}</span>
                    <span v-if="measureErrors[String(experiment.ID)]" role="alert">{{ copy.failed }} <button type="button" @click="fetchExperimentMeasures(experiment.ID)">{{ copy.retry }}</button></span>
                </li>
            </ul>
        </section>

        <section id="calibration-measures" tabindex="-1" class="form-section calibration-stepSection" v-show="experimentIDs.length > 0">
            <div class="calibration-stepHeader">
                <h2>{{ $t('calibration.Source measures') }}</h2>
            </div>
            <ul v-if="sourceMeasures.length > 0" class="list-selected calibration-optionGrid">
                <li v-for="(name, index) in sourceMeasures" :key="index">
                    <input type="checkbox" v-model="measureSelected[name]"
                        :id="'measure-' + index"/>
                    <label :for="'measure-' + index">{{ name }}</label>
                </li>
            </ul>
            <div v-else class="detail-emptyState">
                {{ $t('calibration.(No measures available)') }}
            </div>
            <p v-if="fieldError('calibration-measures')" class="calibration-field-error">{{ fieldError('calibration-measures') }}</p>
        </section>

        <section id="calibration-property" tabindex="-1" class="form-section calibration-stepSection" v-if="currentPartID !== '' && currentPartID != null">
            <p v-if="propertiesLoading" role="status">{{ copy.loading }}</p>
            <p v-if="propertiesError" role="alert">{{ copy.failed }} <button type="button" @click="fetchPartProperties(currentPartID)">{{ copy.retry }}</button></p>
            <div class="calibration-stepHeader">
                <h2>{{ $t('calibration.Target properties') }}</h2>
            </div>
            <div class="list-selected calibration-optionGrid">
                <ul>
                    <li v-for="(name, index) in partProperties" :key="index">
                        <input type="radio" name="propertySelection"
                            @change="onPropertySelectionChanged($event, name)"
                            :id="'partProperty-' + index" :checked="!customizingProperty && !!propertySelected[name]"
                            :required="!customizingProperty" />
                        <label :for="'partProperty-' + index">{{ name }}</label>
                    </li>
                    <li class="calibration-customProperty">
                        <input type="radio" name="propertySelection"
                            @change="customizingProperty=$event.target.checked"
                            id="partProperty-customized" :checked="customizingProperty" />
                        <label for="partProperty-customized">
                            {{ $t('calibration.Customized property') }}
                        </label>
                        <label for="customizedPropertyName" class="sr-only">{{ copy.custom }}</label><input type="text" v-model="customizedPropertyName"
                            id="customizedPropertyName"
                            :disabled="!customizingProperty"
                            :required="customizingProperty" />
                    </li>
                </ul>
            </div>
            <p v-if="fieldError('calibration-property')" class="calibration-field-error">{{ fieldError('calibration-property') }}</p>
        </section>

        <div v-if="status" :role="statusKind === 'error' ? 'alert' : 'status'" class="form-status" :class="'form-status-' + statusKind">
            {{ status }}
        </div>

        <div class="buttonGroup">
            <button type="button" @click="this.$router.back()">
                {{ $t('navigation.Back') }}
            </button>
            <button type="submit" :disabled="isSubmitting">
                {{ $t('calibration.Start calibration') }}
            </button>
        </div>
        </fieldset>
        <p v-if="isSubmitting" role="status">{{ copy.saving }}</p>
    </form>
</div>
</template>

<script>
import PageHeader from '@/components/PageHeader.vue';
import ComboSearch from '@/components/ComboSearch.vue';
import { calibrationPage } from '@/utils/calibrationPage.js';
import '@/assets/PartCalibration.css';
export default { components: { PageHeader, ComboSearch }, mixins: [calibrationPage] };
</script>
