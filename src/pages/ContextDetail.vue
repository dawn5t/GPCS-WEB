<script>
import axios from 'axios';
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
        UnitTree,
        ReferenceList
    },
    props: {
        ID: String
    },
    methods: {
        async fetchItem() {
            try {
                const response = await axios.get('/api/context/detail/' + this.$props['ID']);
                this.context = response.data;
            } catch (error) {
                console.error('Error fetching context:', error);
            }
        }
    }
};
</script>

<template>
<div>
    <div class="title-component">
        <h3>
            <span>{{ $t('context.Context') }}: </span>
            <span class="title-itemName">{{ context.name }}</span>
        </h3>
    </div>
    <ul class="list-detail">
        <li>
            <span>{{ $t('context.ID') }}: </span>
            <span>{{ context.ID }}</span>
        </li>
        <li>
            <span>{{ $t('context.Type') }}: </span>
            <span>{{ context.type }}</span>
        </li>
        <li>
            <span>{{ $t('context.Host') }}: </span>
            <span>{{ context.host }}</span>
        </li>
        <li>
            <span>{{ $t('context.Features') }}:</span>
            <UnitTree v-if="context.unit" :root="context.unit" />
        </li>
        <li>
            <span>{{ $t('context.Reference') }}: </span>
            <ReferenceList :references="context.references" />
        </li>
    </ul>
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
