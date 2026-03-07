<script>

export default {
    data() {
        return {
            prefixMap: {
                'DOI': 'DOI', 
                'link': 'Web', 
                'internal': 'Internal', 
                'database': 'Database'
            }
        }
    },
    props: {
        references: Array
    },
    computed: {
        prefix() {
            var _this = this;
            return (function (type) {
                return type in _this.prefixMap ? 
                       '[' + _this.$t('referenceList.types.' + _this.prefixMap[type]) + ']' : 
                       '';
            });
        }
    }
}
</script>

<template>
<ol class="list-reference">
    <li v-for="reference in references">
        <span>{{ prefix(reference.type) }} </span>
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
</template>
