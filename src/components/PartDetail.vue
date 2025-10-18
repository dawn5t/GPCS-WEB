<script>
import axios from 'axios';

export default {
    data() {
        return {
            part: {}
        };
    },
    created() {
        this.fetchList();
    },
    props: {
        ID: String
    },
    methods: {
        async fetchList() {
          try {
              const response = await axios.get('/api/part/detail/' + 
                                               this.$props['ID']);
              this.part = response.data;
          } catch (error) {
              console.error('Error fetching part:', error);
          }
        }
    }
};
</script>

<template>
<div>
    <div class="title-component">
        <h3>
            <span>Part: </span>
            <span class="title-itemName">{{ part.name }}</span>
        </h3>
    </div>
    <ul class="list-detail">
        <li>
            <span>ID: </span>
            <span>{{ part.ID }}</span>
        </li>
        <li>
            <span>Type: </span>
            <span>{{ part.functionality }}</span>
        </li>
        <li>
            <span>Sequence: </span>
            <div>
                <span class="sequence">{{ part.sequence }}</span>
            </div>
        </li>
        <li>
            <span>Reference: </span>
            <ol class="list-reference">
                <li v-for="reference in part.references" :key="reference.ID">
                    <a v-if="reference.link" :href="reference.link" target="_blank">
                        <span class="reference">{{ reference.namespace }}: </span>
                        <span class="reference">{{ reference.ID }}</span>
                    </a>
                    <span v-else>
                        <span class="reference">{{ reference.namespace }}: </span>
                        <span class="reference">{{ reference.ID }}</span>
                    </span>
                </li>
            </ol>
        </li>
    </ul>
    <div>
        <button class="button-back" @click="this.$router.back()"><< Back</button>
    </div>
</div>
</template>
