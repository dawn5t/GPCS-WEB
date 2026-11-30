<script>
import axios from 'axios';
import { markRaw } from 'vue';
import { catalogDataContext } from '@/auth.js';
import PageHeader from '@/components/PageHeader.vue';
import SectionNav from '@/components/SectionNav.vue';
import BiologicalBackground from '@/components/BiologicalBackground.vue';
import StatusNote from '@/components/StatusNote.vue';
import StrengthSummary from '@/components/StrengthSummary.vue';
import MeasurementSelector from '@/components/MeasurementSelector.vue';
import SampleStatisticsDetails from '@/components/SampleStatisticsDetails.vue';
import SequenceFeatureViewer from '@/components/SequenceFeatureViewer.vue';
import PartOriginalFiles from '@/components/PartOriginalFiles.vue';
import { normalizeMeasurements, selectStrength } from '@/utils/partStrength.js';
import { createPartSampleSelection } from '@/utils/partSampleSelection.js';
import { normalizeFeatures } from '@/utils/sequenceFeatures.js';
import MeasureCollectionTooltip from '/src/components/MeasureCollectionTooltip.vue';
import CalibrationPreview from '@/components/CalibrationPreview.vue';
import PartPreview from '/src/components/PartPreview.vue';
import PartRelationships from '@/components/PartRelationships.vue';
import ReferenceList from '/src/components/ReferenceList.vue';
import PropertyExport from '@/components/PropertyExport.vue';

export default {
    data() {
        return {
            part: {},
            loading: true,
            loadError: false,
            requestGeneration: 0,
            requestController: null,
            strengthSelection: null,
            selectorOpen: false,
            sampleSelection: null,
            sampleState: null,
            selectedFeatureID: null,
            exportError: false,
            exportingCurrent: false,
            exportAttempt: 0,
        };
    },
    created() {
        this.sampleSelection = markRaw(createPartSampleSelection({
            client: axios,
            getScope: () => ({ partID: Number(this.ID), context: this.dataContext }),
            onChange: state => { this.sampleState = markRaw(state); },
            save: this.saveSampleJSON,
        }));
        this.fetchItem();
    },
    beforeUnmount() {
        this.requestGeneration += 1;
        this.exportAttempt += 1;
        this.requestController?.abort();
        this.sampleSelection.clear();
    },
    components: {
        PageHeader, SectionNav, BiologicalBackground, StatusNote, StrengthSummary, MeasurementSelector, SequenceFeatureViewer,
        MeasureCollectionTooltip, 
        CalibrationPreview, 
        PartPreview, 
        ReferenceList,
        PropertyExport,
        PartRelationships, PartOriginalFiles, SampleStatisticsDetails
    },
    props: {
        ID: String
    },
    computed: {
        copy() {
            return this.$i18n.locale === 'zh' ? {
                loading: '正在读取元件…', error: '元件读取失败', retry: '重试',
                sequence: '序列与标注', more: '更多属性与批量导出',
                exportNote: '在下方选择需要导出的结果。此处选择不会改变上方显示的强度。',
                selected: '已选结果', total: '全部结果', exportError: '导出失败，请重试。',
                strength: '测量强度', background: '生物背景', references: '参考资料', relationships: '关联数据',
            } : {
                loading: 'Loading part…', error: 'Unable to load this part', retry: 'Retry',
                sequence: 'Sequence and annotations', more: 'More properties and batch export',
                exportNote: 'Select results to export below. These selections do not change the strength displayed above.',
                selected: 'Selected results', total: 'All results', exportError: 'Export failed. Please try again.',
                strength: 'Measured strength', background: 'Biological background', references: 'References', relationships: 'Related data',
            };
        },
        dataContext() { return catalogDataContext.value; },
        measurements() { return normalizeMeasurements(this.part); },
        sections() {
            return ['strength', 'sequence', 'background', 'references', 'relationships'].map(name =>
                ({ id: `part-${name}`, label: this.copy[name] }));
        },
        strengthResult() {
            return selectStrength({ measurements: this.measurements, selection: this.strengthSelection,
                displayDefault: this.part.strengthDisplayDefault });
        },
        canRestoreDefaultStrength() {
            return this.strengthSelection !== null || !!this.sampleState?.manuallyApplied;
        },
        appliedStrengthSelection() {
            return this.strengthSelection ?? (this.strengthResult.measurement
                ? { measurementID: this.strengthResult.measurement.id } : null);
        },
        sequenceFeatures() { return normalizeFeatures(this.part); },
        currentProperties() {
            return !this.sampleState?.applied && this.strengthResult.measurement ? [this.strengthResult.measurement.raw] : [];
        },
        propertyGroups() {
            return Object.fromEntries(Object.entries(this.part.properties || {}).map(([name, records]) =>
                [name, Array.isArray(records) ? records.filter(record => record && typeof record === 'object' && record.measure) : []]));
        },
        propertyColumns() {
            return Object.fromEntries(Object.entries(this.propertyGroups).map(([name, records]) => [name, {
                quantity: records.some(record => record.measure.name && record.measure.name !== name),
                reference: records.some(record => record.referenceID),
                calibration: records.some(record => record.calibrationID),
            }]));
        },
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
            const properties = this.propertyGroups;
            if (!properties)
                return 0;
            let count = 0;
            for (const name in properties)
                count += properties[name].length;
            return count;
        }
    },
    methods: {
        focusSection(id) {
            this.$nextTick(() => document.getElementById(id)?.focus({ preventScroll: true }));
        },
        async fetchItem(ID = null) {
          if (!ID)
              ID = this.$props['ID'];
          const generation = ++this.requestGeneration;
          this.requestController?.abort();
          this.requestController = markRaw(new AbortController());
          this.part = {};
          this.loading = true;
          this.loadError = false;
          this.selectorOpen = false;
          this.sampleSelection.clear();
          this.strengthSelection = null;
          void this.sampleSelection.loadDefault();
          this.selectedFeatureID = null;
          this.exportError = false;
          this.exportingCurrent = false;
          this.exportAttempt += 1;
          try {
              const response = await axios.get('/api/part/detail/' + encodeURIComponent(ID), {
                  signal: this.requestController.signal,
              });
              if (generation !== this.requestGeneration) return;
              if (!response.data || typeof response.data !== 'object' || Array.isArray(response.data))
                  throw new Error('Invalid part response');
              this.part = response.data;
          } catch (error) {
              if (generation === this.requestGeneration && !axios.isCancel(error))
                  this.loadError = true;
          } finally {
              if (generation === this.requestGeneration) this.loading = false;
          }
          await this.$nextTick();
          if (generation !== this.requestGeneration || this.loadError) return;
          const section = this.sections.find(item => `#${item.id}` === this.$route.hash);
          if (section) {
              const target = document.getElementById(section.id);
              target?.focus({ preventScroll: true });
              target?.scrollIntoView({ block: 'start' });
          }
        },
        applyStrength(selection) {
            this.strengthSelection = selection;
            this.sampleSelection.clear(true);
            this.finishSelection();
        },
        closeSelector() {
            this.sampleSelection.close();
            this.selectorOpen = false;
        },
        finishSelection() {
            this.selectorOpen = false;
            this.exportError = false;
            this.exportAttempt += 1;
            this.exportingCurrent = false;
        },
        async applySampleSelection(retry = false) {
            const generation = this.requestGeneration;
            const applied = await (retry ? this.sampleSelection.retry() : this.sampleSelection.apply());
            if (applied && generation === this.requestGeneration && !this.sampleState?.draft && this.sampleState?.applied) {
                this.finishSelection();
                this.$nextTick(() => this.$refs.strengthSummary?.$el.querySelector('.strength-summary__actions button')?.focus());
            }
        },
        retrySampleRead() {
            if (this.sampleState?.retryAction === 'download') return this.sampleSelection.download();
            if (this.sampleState?.retryAction === 'details') return this.viewSampleDetails();
            return this.sampleSelection.loadDefault();
        },
        async viewSampleDetails() {
            if (!await this.sampleSelection.loadDetails()) return;
            this.$nextTick(() => {
                const details = this.$refs.sampleDetails;
                if (!details) return;
                details.open = true;
                const target = details.querySelector('#part-sample-details');
                target?.focus({ preventScroll: true });
                target?.scrollIntoView({ block: 'start' });
            });
        },
        saveSampleJSON({ fileName, text }) {
            const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = fileName;
            document.body.appendChild(link);
            try {
                link.click();
            } finally {
                link.remove();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            }
        },
        restoreDefaultStrength() {
            this.applyStrength(null);
            void this.sampleSelection.loadDefault();
            this.$nextTick(() => document.querySelector('#part-strength .strength-summary__actions button')?.focus());
        },
        async exportCurrent() {
            if (this.exportingCurrent || !this.currentProperties.length) return;
            const generation = this.requestGeneration;
            const attempt = ++this.exportAttempt;
            this.exportError = false;
            this.exportingCurrent = true;
            try { await this.$refs.currentExport.exportHTML(); }
            catch { if (generation === this.requestGeneration && attempt === this.exportAttempt) this.exportError = true; }
            finally { if (generation === this.requestGeneration && attempt === this.exportAttempt) this.exportingCurrent = false; }
        },
        selectedProperties() {
            let selectedProperties = Array();
            const properties = this.propertyGroups;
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
            for (let name in this.propertyGroups)
            {
                if (name == propertyName)
                {
                    for (let property of this.propertyGroups[name])
                        property.selected = event.target.checked;
                }
            }
        }
    },
    watch: {
        ID(newVal, oldVal) {
            if (newVal && newVal !== oldVal)
                this.fetchItem(newVal);
        },
        dataContext() { this.fetchItem(); },
    }
};
</script>

<template>
<div class="gpcs-part-detail" :aria-busy="loading">
    <p v-if="loading" role="status">{{ copy.loading }}</p>
    <StatusNote v-else-if="loadError" kind="error" :title="copy.error">
        <template #actions><button class="gpcs-button" @click="fetchItem()">{{ copy.retry }}</button></template>
    </StatusNote>
    <template v-else>
    <PageHeader :title="part.name || String(ID)" :eyebrow="$t('navigation.Parts')">
        <div class="gpcs-part-detail__identity"><span>{{ $t('part.ID') }} {{ part.ID }}</span><span v-if="part.functionality">{{ displayedPartType(part.functionality) }}</span></div>
    </PageHeader>

    <StrengthSummary id="part-strength" ref="strengthSummary" tabindex="-1" :state="strengthResult.state" :reason="strengthResult.reason" :measurement="strengthResult.measurement"
        :is-standard="strengthResult.isStandard || false" :can-restore-default="canRestoreDefaultStrength"
        :has-experiments="sampleState?.hasExperiments" :sample-selection="sampleState?.applied" :pending="sampleState?.defaultPending" :issue="sampleState?.issue"
        @select="selectorOpen = true" @restore-default="restoreDefaultStrength" @export-current="exportCurrent" @sample-details="viewSampleDetails" />
    <p v-if="exportError" role="alert">{{ copy.exportError }}</p>
    <p v-if="sampleState?.issue" role="alert">{{ $t(`sampleStatistics.issues.${sampleState.issue}`) }}
        <button type="button" class="gpcs-button" @click="retrySampleRead">{{ copy.retry }}</button>
    </p>
    <p v-if="sampleState?.detailsPending" role="status">{{ $t('sampleStatistics.loadingGroups') }}</p>
    <details v-if="sampleState?.applied?.group.records" ref="sampleDetails" class="gpcs-part-detail__more">
        <summary>{{ $t('sampleStatistics.details') }}</summary>
        <SampleStatisticsDetails :selection="sampleState.applied"
            :downloading="sampleState.downloading" @download="sampleSelection.download" />
    </details>
    <div hidden><PropertyExport ref="currentExport" :ID="part.ID" :properties="currentProperties" :urlPrefix="urlPrefix" /></div>
    <MeasurementSelector :open="selectorOpen" :measurements="measurements" :selection="appliedStrengthSelection"
        :has-experiments="sampleState?.hasExperiments" :sample-applied="!!sampleState?.applied" :sample-draft="sampleState?.draft"
        @apply="applyStrength" @cancel="closeSelector"
        @sample-open="sampleSelection.open" @sample-close="sampleSelection.close"
        @sample-experiment="sampleSelection.selectExperiment" @sample-group="sampleSelection.selectGroup"
        @sample-more="sampleSelection.loadMore" @sample-apply="applySampleSelection()"
        @sample-retry="applySampleSelection(true)" />

    <SectionNav :items="sections" @select="focusSection" />

    <section id="part-sequence" tabindex="-1" class="gpcs-part-detail__section gpcs-part-detail__sequence" aria-labelledby="part-sequence-title">
        <h2 id="part-sequence-title">{{ copy.sequence }}</h2>
        <SequenceFeatureViewer :sequence="part.sequence || ''" :features="sequenceFeatures"
            :insert-start="part.insertStart" :insert-stop="part.insertStop"
            :selected-feature-i-d="selectedFeatureID" @select-feature="selectedFeatureID = $event" />
        <PartOriginalFiles :part-i-d="part.ID" :source-files="part.sourceFiles || []" />
    </section>

    <details v-if="totalPropertyCount" class="gpcs-part-detail__more">
        <summary>{{ $t('sampleStatistics.exportProperties') }}</summary>
        <template v-if="totalPropertyCount">
        <div class="detail-sectionHeader">
            <div class="gpcs-part-detail__counts"><span>{{ copy.selected }}: {{ selectedPropertyCount }}</span><span>{{ copy.total }}: {{ totalPropertyCount }}</span></div>
            <div class="detail-sideSummary">
                <div class="detail-exportAction">
                    <PropertyExport :ID="part.ID" :properties="selectedProperties()" 
                        :urlPrefix="urlPrefix" :label="$t('sampleStatistics.exportSelected', { count: selectedPropertyCount })" />
                </div>
            </div>
        </div>
        <div class="detail-sectionBody">
            <ul class="list-property">
                <li v-for="(propertyCollection, propertyName) in propertyGroups" :key="propertyName">
                <section v-if="propertyCollection.length > 0" class="detail-propertyGroup">
                    <div class="detail-propertyHeader">
                        <h4>
                            <span class="title-itemName">{{ propertyName === 'strength' ? $t('catalog.Strength') : propertyName }}</span>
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
                                <th v-if="propertyColumns[propertyName].quantity">{{ $t('part.properties.Quantity') }}</th>
                                <th>{{ $t('part.properties.Value') }}</th>
                                <th>{{ $t('part.properties.Unit') }}</th>
                                <th v-if="propertyColumns[propertyName].reference">{{ $t('part.properties.Ref part') }}</th>
                                <th v-if="propertyColumns[propertyName].calibration">{{ $t('part.properties.Calibration') }}</th>
                                <th>{{ $t('part.properties.Condition') }}</th>
                                <th>{{ copy.selected }}</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="(property, propertyIndex) in propertyCollection" :key="propertyIndex">
                                <td v-if="propertyColumns[propertyName].quantity">{{ property.measure.name }}</td>
                                <td>{{ property.measure.value }}</td>
                                <td>{{ property.measure.unit }}</td>
                                <td v-if="propertyColumns[propertyName].reference">
                                    <RouterLink v-if="property.referenceID" 
                                        :to="{name: 'part', params: {ID: property.referenceID}}" 
                                        @mouseover="showPartPreview($event, property.referenceID)"
                                        @mouseleave="this.$refs.partPreview.blur()">
                                        {{ property.referenceID }}
                                    </RouterLink>
                                </td>
                                <td v-if="propertyColumns[propertyName].calibration">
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
                                    <input type="checkbox" class="input-checkbox" v-model="property.selected"
                                        :aria-label="`${copy.selected}: ${propertyName} ${propertyIndex + 1}, ${property.measure.value} ${property.measure.unit || ''}`" />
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
        </template>
    </details>

    <section id="part-background" tabindex="-1" class="gpcs-part-detail__section" aria-labelledby="part-background-title">
        <h2 id="part-background-title">{{ copy.background }}</h2>
        <BiologicalBackground :note="part.note" />
    </section>

    <section id="part-references" tabindex="-1" class="gpcs-part-detail__section" aria-labelledby="part-references-title">
        <h2 id="part-references-title">{{ copy.references }}</h2>
        <ReferenceList :references="part.references" />
    </section>

    <PartRelationships
        id="part-relationships" tabindex="-1"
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
    </template>
</div>
</template>

<style scoped>
.gpcs-part-detail { display: grid; gap: 2rem; min-width: 0; padding-bottom: 2rem; }
.gpcs-part-detail__identity, .gpcs-part-detail__counts { display: flex; flex-wrap: wrap; gap: 8px 24px; color: var(--color-text-secondary); }
.gpcs-part-detail__section { display: grid; gap: 1rem; min-width: 0; border-top: 1px solid var(--color-border-soft); padding-top: 1.5rem; }
.gpcs-part-detail__section h2 { font-size: 1.25rem; font-weight: 600; }
.gpcs-part-detail__sequence { border-top: 0; padding-top: 0; }
.gpcs-part-detail__more { min-width: 0; border-block: 1px solid var(--color-border-soft); padding-block: .5rem; }
.gpcs-part-detail__more summary { cursor: pointer; padding-block: .75rem; font-weight: 600; }
.gpcs-part-detail__more > p { margin-block: .75rem 1rem; color: var(--color-text-secondary); }
.gpcs-part-detail__more .detail-sectionHeader { margin-bottom: 1rem; }
.gpcs-part-detail__more .detail-propertyGroup { border: 0; border-radius: 0; padding: 1rem 0; background: transparent; box-shadow: none; }
.gpcs-part-detail__more .detail-propertyHeader { margin-bottom: .5rem; }
.gpcs-part-detail :deep(.table-measure th), .gpcs-part-detail :deep(.table-measure td) { background: white; }
.gpcs-part-detail :deep(a) { overflow-wrap: anywhere; }
.gpcs-part-detail :deep([id^='part-']) { scroll-margin-top: 6rem; }
.gpcs-part-detail > [tabindex='-1']:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 6px; }
</style>
