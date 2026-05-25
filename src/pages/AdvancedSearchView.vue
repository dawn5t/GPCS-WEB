<template>
<div class="advanced-page">
    <section class="advanced-pageHero">
        <div>
            <p class="detail-eyebrow">{{ $t('home.Advanced Search') }}</p>
            <h2>{{ $t('searchBar.Advanced title') }}</h2>
            <p class="form-summary">{{ $t('searchBar.Advanced summary') }}</p>
        </div>
    </section>

    <section class="advanced-pagePanel">
        <AdvancedSearchBar ref="advancedSearch" 
            @entityChanged="onEntityChanged" @submit="search"/>
    </section>

    <PaginationBar :itemCount="pagination.itemCount" :pageIndex="pageIndex" 
        :pageSize="pageSize" @changed="fetchList" />

    <section class="advanced-pagePanel">
        <div class="list-headerIntro">
            <p class="list-eyebrow">{{ $t('searchBar.entityType.' + entityType) }}</p>
            <h3>{{ $t('searchBar.Advanced results') }}</h3>
            <p class="list-summary">
                {{ $t('searchBar.List summary', { count: pagination.itemCount, shown: items ? items.length : 0 }) }}
            </p>
        </div>
        <div v-if="items && items.length > 0" class="table-scroll">
            <table class="table-view">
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
        </div>
        <div v-else class="list-emptyState">
            {{ $t('searchBar.No items found') }}
        </div>
    </section>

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
            items: [],
            fieldMapping: {
                context: ['ID', 'name', 'type', 'host'],
                part: ['ID', 'name', 'functionality', 'sequence'],
                experiment: ['ID', 'name', 'date', 'author'],
                method: ['ID', 'name', 'date', 'author']
            },
            pagination: {itemCount: 0, pageIndex: 1},
            pageIndex: 1,
            pageSize: 100,
            fetchSequence: 0,
            entityType: 'context'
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
            const requestSequence = ++this.fetchSequence;
            try {
                const response = await axios.get('/api/' + this.entityType + '/view',
                    {params: {filter: this.filter, 
                              pageIndex: pageIndex, pageSize: this.pageSize}});
                if (requestSequence != this.fetchSequence)
                    return;
                this.items = response.data.items;
                this.pagination = response.data.pagination;
                this.pageIndex = pageIndex;
            } catch (error) {
                if (requestSequence == this.fetchSequence)
                {
                    this.items = [];
                    this.pagination = {itemCount: 0, pageIndex: pageIndex};
                    this.pageIndex = pageIndex;
                }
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
            this.fetchSequence++;
            this.entityType = this.$refs.advancedSearch.selectedEntity;
            this.items = [];
            this.pagination = {itemCount: 0, pageIndex: 1};
            this.pageIndex = 1;
        }
    }
};
</script>
