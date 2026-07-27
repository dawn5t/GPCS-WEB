<script>
import axios from 'axios';
import MeasureCollectionTooltip from '/src/components/MeasureCollectionTooltip.vue';
import ReferenceList from '/src/components/ReferenceList.vue';
import ContextPreview from '/src/components/ContextPreview.vue';
import PartPreview from '/src/components/PartPreview.vue';

import '@/assets/ExperimentSelectionExport.css';

export default {
    data() {
        return {
            experiment: {},
            method: null
        };
    },
    created() {
        this.fetchItem();
    },
    watch: {
        ID() {
            this.fetchItem();
        },
    },
    computed: {
        associationCounts() {
            const records = this.experiment.records ?? [];
            const contextIDs = new Set(
                records.map(record => record.contextID)
                    .filter(ID => ID !== null && ID !== undefined),
            );
            const partIDs = new Set(
                records.flatMap(record => record.partIDs ?? [])
                    .filter(ID => ID !== null && ID !== undefined),
            );
            return {
                records: records.length,
                contexts: contextIDs.size,
                parts: partIDs.size,
                methods: this.experiment.methodID ? 1 : 0,
            };
        },
    },
    components: {
        MeasureCollectionTooltip, 
        ContextPreview, 
        PartPreview, 
        ReferenceList
    },
    props: {
        ID: String
    },
    methods: {
        async fetchItem() {
            this.experiment = {};
            this.method = null;
            try {
                const response = await axios.get('/api/experiment/detail/' + 
                                                this.$props['ID']);
                this.experiment = response.data;
            } catch (error) {
                console.error('Error fetching experiment:', error);
            }
            if (this.experiment.methodID)
                await this.fetchMethod(this.experiment.methodID);
        },
        async fetchMethod(ID) {
            try {
                const response = await axios.get(
                    '/api/method/detail/' + ID,
                );
                this.method = response.data;
            } catch (error) {
                console.error('Error fetching method:', error);
            }
        },
        showContextPreview(event, ID) {
            const preview = this.$refs.contextPreview;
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
<div class="detail-page">
    <section class="detail-hero">
        <div class="detail-heroMain">
            <p class="detail-eyebrow">{{ $t('navigation.Experiments') }}</p>
            <h2>{{ experiment.name }}</h2>
            <div class="detail-meta">
                <span class="detail-chip">{{ $t('experiment.ID') }}: {{ experiment.ID }}</span>
                <span class="detail-chip">{{ $t('experiment.Date') }}: {{ experiment.date }}</span>
                <span class="detail-chip">{{ $t('experiment.Author') }}: {{ experiment.author }}</span>
            </div>
        </div>
        <div class="detail-sideSummary">
            <span class="detail-sideLabel">{{ $t('experiment.Method') }}</span>
            <RouterLink v-if="experiment.methodID && method" 
                :to="{name: 'method', params: {ID: experiment.methodID}}">
                {{ method.name }}
            </RouterLink>
            <span v-else>{{ $t('experiment.None') }}</span>
        </div>
    </section>

    <section class="detail-section">
        <h3>{{ $t('experiment.Association summary') }}</h3>
        <div class="detail-sectionBody">
            <div class="experiment-associationSummary">
                <div
                    v-for="name in [
                        'records',
                        'contexts',
                        'parts',
                        'methods',
                    ]"
                    :key="name"
                    class="experiment-associationCard">
                    <span>
                        {{ $t(`experiment.Association counts.${name}`) }}
                    </span>
                    <strong>{{ associationCounts[name] }}</strong>
                </div>
            </div>
            <p class="experiment-associationNote">
                {{ $t('experiment.Association note') }}
            </p>
        </div>
    </section>

    <section class="detail-section">
        <h3>{{ $t('experiment.Global setup') }}</h3>
        <div class="detail-sectionBody">
            <div v-if="experiment.globalEnvironment && experiment.globalEnvironment.length > 0" class="table-scroll">
                <table class="table-measure table-measure-autoWidth">
                <thead>
                    <tr>
                        <th>{{ $t('measure.Name') }}</th>
                        <th>{{ $t('measure.Value') }}</th>
                        <th>{{ $t('measure.Unit') }}</th>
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
            <p v-else class="detail-emptyState">{{ $t('experiment.None') }}</p>
        </div>
    </section>

    <section class="detail-section">
        <h3>{{ $t('experiment.Records') }}</h3>
        <div class="detail-sectionBody table-scroll">
            <table class="table-measure" ref="recordTable">
            <thead>
                <tr>
                    <th>{{ $t('experiment.record.Sample ID') }}</th>
                    <th>{{ $t('experiment.record.Name') }}</th>
                    <th>{{ $t('experiment.record.Value') }}</th>
                    <th>{{ $t('experiment.record.Unit') }}</th>
                    <th>{{ $t('experiment.record.Context') }}</th>
                    <th>{{ $t('experiment.record.Part') }}</th>
                    <th>{{ $t('experiment.record.Environment') }}</th>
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
                            :to="{name: 'context', params: {ID: record.contextID}}" 
                            @mouseover="showContextPreview($event, record.contextID)" 
                            @mouseleave="this.$refs.contextPreview.blur()">
                        {{ record.contextID }}
                        </RouterLink>
                    </td>
                    <td>
                        <span v-for="(ID, index) in record.partIDs">
                            <span v-if="index">,</span>
                            <RouterLink v-if="ID" :to="{name: 'part', params: {ID: ID}}" 
                                @mouseover="showPartPreview($event, ID)" 
                                @mouseleave="this.$refs.partPreview.blur()">
                                {{ ID }}    
                            </RouterLink>
                        </span>
                    </td>
                    <td>
                        <MeasureCollectionTooltip :conditions="record.environment" />
                    </td>
                </tr>
            </tbody>
            <ContextPreview ref="contextPreview" />
            <PartPreview ref="partPreview" />
            </table>
        </div>
    </section>

    <section class="detail-section">
        <h3>{{ $t('experiment.Reference') }}</h3>
        <div class="detail-sectionBody">
            <ReferenceList :references="experiment.references" />
        </div>
    </section>

    <div class="buttonGroup">
        <button @click="this.$router.back()">
            << {{ $t('navigation.Back') }}
        </button>
        <button @click="this.$router.push({name: 'experimentUpdate', 
                                           params: { ID: this.ID }})">
            {{ $t('navigation.Edit') }}
        </button>
    </div>
</div>
</template>
