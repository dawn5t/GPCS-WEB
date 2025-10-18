<script>
import axios from 'axios';

export default {
    data() {
        return {
            context: {}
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
              const response = await axios.get('/api/context/detail/' + 
                                               this.$props['ID']);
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
            <span>Context: </span>
            <span class="title-itemName">{{ context.name }}</span>
        </h3>
    </div>
    <ul class="list-detail">
        <li>
            <span>ID: </span>
            <span>{{ context.ID }}</span>
        </li>
        <li>
            <span>Type: </span>
            <span>{{ context.type }}</span>
        </li>
        <li>
            <span>Host: </span>
            <span>{{ context.host }}</span>
        </li>
        <li>
            <span>Reference: </span>
            <ol class="list-reference">
                <li v-for="reference in context.references" :key="reference.ID">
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
