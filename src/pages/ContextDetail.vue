<script>
import axios from 'axios';
import ContextRelationships from '@/components/ContextRelationships.vue';
import ReferenceList from '/src/components/ReferenceList.vue';
import UnitTree from '/src/components/UnitTree.vue';

export default {
    data() {
        return {
            context: {}
        };
    },
    created() {
        this.fetchItem();
    },
    components: {
        ContextRelationships,
        UnitTree,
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
                const response = await axios.get('/api/context/detail/' + ID);
                this.context = response.data;
            } catch (error) {
                console.error('Error fetching context:', error);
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
            <p class="detail-eyebrow">{{ $t('navigation.Contexts') }}</p>
            <h2>{{ context.name }}</h2>
            <div class="detail-meta">
                <span class="detail-chip">{{ $t('context.ID') }}: {{ context.ID }}</span>
                <span class="detail-chip">{{ $t('context.Type') }}: {{ context.type }}</span>
                <span class="detail-chip">{{ $t('context.Host') }}: {{ context.host }}</span>
            </div>
        </div>
    </section>

    <section class="detail-section">
        <h3>{{ $t('context.Features') }}</h3>
        <div class="detail-sectionBody">
            <UnitTree v-if="context.unit" :root="context.unit" />
            <p v-else class="detail-emptyState">{{ $t('experiment.None') }}</p>
        </div>
    </section>

    <section class="detail-section">
        <h3>{{ $t('context.Reference') }}</h3>
        <div class="detail-sectionBody">
            <ReferenceList :references="context.references" />
        </div>
    </section>

    <ContextRelationships :ID="ID" />

    <div class="buttonGroup">
        <button @click="this.$router.back()">
            << {{ $t('navigation.Back') }}
        </button>
        <button @click="this.$router.push({name: 'contextUpdate', 
                                           params: { ID: this.ID }})">
            {{ $t('navigation.Edit') }}
        </button>
    </div>
</div>
</template>
