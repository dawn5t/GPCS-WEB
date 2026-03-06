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
<div>
    <div class="title-component">
        <h3>
            <span>{{ $t('method.Method') }}: </span>
            <span class="title-itemName">{{ method.name }}</span>
        </h3>
    </div>
    <ul class="list-detail">
        <li>
            <span>{{ $t('method.ID') }}: </span>
            <span>{{ method.ID }}</span>
        </li>
        <li>
            <span>{{ $t('method.Date') }}: </span>
            <span>{{ method.date }}</span>
        </li>
        <li>
            <span>{{ $t('method.Author') }}: </span>
            <span>{{ method.author }}</span>
        </li>
        <li>
            <div>{{ $t('method.Operating steps') }}: </div>
            <OperationView :operations="method.operations" />
        </li>
        <li>
            <span>{{ $t('context.Reference') }}: </span>
            <ReferenceList :references="method.references" />
        </li>
    </ul>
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
