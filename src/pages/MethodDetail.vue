<script>
import axios from 'axios';
import OperationView from '/src/components/OperationView.vue';
import ReferenceList from '/src/components/ReferenceList.vue';

export default {
    data() {
        return {
            method: {}
        };
    },
    created() {
        this.fetchItem();
    },
    components: {
        OperationView, 
        ReferenceList
    },
    props: {
        ID: String
    },
    methods: {
        async fetchItem() {
          try {
              const response = await axios.get('/api/method/detail/' + 
                                               this.$props['ID']);
              this.method = response.data;
          } catch (error) {
              console.error('Error fetching method:', error);
          }
        }
    }
};
</script>

<template>
<div class="detail-page">
    <section class="detail-hero">
        <div class="detail-heroMain">
            <p class="detail-eyebrow">{{ $t('navigation.Methods') }}</p>
            <h2>{{ method.name }}</h2>
            <div class="detail-meta">
                <span class="detail-chip">{{ $t('method.ID') }}: {{ method.ID }}</span>
                <span class="detail-chip">{{ $t('method.Date') }}: {{ method.date }}</span>
                <span class="detail-chip">{{ $t('method.Author') }}: {{ method.author }}</span>
            </div>
        </div>
    </section>

    <section class="detail-section">
        <h3>{{ $t('method.Operating steps') }}</h3>
        <div class="detail-sectionBody">
            <OperationView :operations="method.operations" />
        </div>
    </section>

    <section class="detail-section">
        <h3>{{ $t('context.Reference') }}</h3>
        <div class="detail-sectionBody">
            <ReferenceList :references="method.references" />
        </div>
    </section>

    <div class="buttonGroup">
        <button @click="this.$router.back()">
            << {{ $t('navigation.Back') }}
        </button>
        <button @click="this.$router.push({name: 'methodUpdate', 
                                           params: { ID: this.ID }})">
            {{ $t('navigation.Edit') }}
        </button>
    </div>
</div>
</template>
