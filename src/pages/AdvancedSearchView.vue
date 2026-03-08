<template>
<div>
    <AdvancedSearchBar ref="advancedSearch" 
        @entityChanged="onEntityChanged" @submit="search"/>
    
    <PaginationBar :itemCount="pagination.itemCount" :pageIndex="pageIndex" 
        :pageSize="pageSize" @changed="fetchList" />
    
    <table class="table-view" v-if="items">
        <thead>
            <tr>
                <th v-for="field in getVisibleFields()" :key="field">
                    {{ $t(entityType + '.' + field[0].toUpperCase() + field.slice(1)) }}
                </th>
            </tr>
        </thead>
        <tbody>
            <tr v-for="item in items" :key="item.ID">
                <td class="table-column" v-for="field in getVisibleFields()" :key="field">
                    <RouterLink v-if="field == 'ID' || field == 'name'" 
                        :to="{name: entityType, params: {ID: item.ID}}">
                        {{ displayedValue(item[field]) }}
                    </RouterLink>
                    <span v-else>{{ displayedValue(item[field]) }}</span>
                </td>
            </tr>
        </tbody>
    </table>
    
    <PaginationBar :itemCount="pagination.itemCount" :pageIndex="pageIndex" 
        :pageSize="pageSize" @changed="fetchList" />
</div>
</template>

<script>
import axios from 'axios';
import AdvancedSearchBar from '@/components/AdvancedSearchBar.vue';
import PaginationBar from '@/components/PaginationBar.vue';

export default {
    data() {
        return {
            items: null,
            fieldMapping: {
                context: ['ID', 'name', 'type', 'host', 'partID'],
                part: ['ID', 'name', 'functionality', 'sequence'],
                experiment: ['ID', 'name', 'date', 'author'],
                method: ['ID', 'name', 'date', 'author']
            },
            pagination: {itemCount: 0, pageIndex: 1},
            pageIndex: 1,
            pageSize: 100,
            entityType: null
        };
    },
    components: {
        AdvancedSearchBar,
        PaginationBar
    },
    computed: {
        displayedValue() {
            return function(value) {
                if (typeof value == 'number')
                    return value;
                if (typeof value == 'string')
                {
                    if (value.length <= 80)
                        return value;
                    return value.substring(0, 80) + '...';
                }
                return ''
            }
        }
    },
    methods: {
        async fetchList(pageIndex = 1) {
            try {
                const response = await axios.get('/api/' + this.entityType + '/view',
                    {params: {filter: this.filter, 
                              pageIndex: pageIndex, pageSize: this.pageSize}});
                this.items = response.data.items;
                this.pagination = response.data.pagination;
                this.pageIndex = pageIndex;
            } catch (error) {
                console.error('Error fetching items:', error);
            }
        },
        async search() {
            this.filter = this.$refs.advancedSearch.buildFilter();
            await this.fetchList();
        },
        getVisibleFields() {
            if (this.entityType in this.fieldMapping)
                return this.fieldMapping[this.entityType]
            return [];
        },
        onEntityChanged() {
            this.entityType = this.$refs.advancedSearch.selectedEntity;
            this.items = null;
        }
    }
};
</script>