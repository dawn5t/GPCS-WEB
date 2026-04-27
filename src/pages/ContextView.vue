<template>
<div class="list-page">
    <section class="list-headerCard">
        <div class="list-headerIntro">
            <p class="list-eyebrow">{{ $t('navigation.Contexts') }}</p>
            <h2>{{ $t('context.Context') }}</h2>
            <p class="list-summary">
                {{ $t('searchBar.List summary', { count: pagination.itemCount, shown: currentItemCount }) }}
            </p>
        </div>
        <div class="list-toolbar">
            <SearchBar ref="searchBar" :searchType="'context'" :defaultField="'name'" 
                       :fields="{ID: 'ID', name: 'Name', contextType: 'Type', 
                                 host: 'Host', partID: 'Part ID'}" 
                       @submit="search" />
            <div class="list-toolbarAction">
                <RouterLink to="/upload/context">
                    <button class="button-upload" @click="uploadClicked">{{ $t('context.Upload') }}</button>
                </RouterLink>
            </div>
        </div>
    </section>

    <PaginationBar :itemCount="pagination.itemCount" :pageIndex="pageIndex" 
        :pageSize="pageSize" @changed="fetchList" />

    <section class="list-tableSection">
        <div v-if="hasItems" class="table-scroll">
            <table class="table-view">
            <thead>
                <tr>
                    <th>{{ $t('context.ID') }}</th>
                    <th>{{ $t('context.Name') }}</th>
                    <th>{{ $t('context.Type') }}</th>
                    <th>{{ $t('context.Host') }}</th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="context in items" :key="context.ID">
                    <td>
                        <RouterLink :to="{name: 'context', params: {ID: context.ID}}">
                        {{ context.ID }}
                        </RouterLink>
                    </td>
                    <td>
                        <RouterLink :to="{name: 'context', params: {ID: context.ID}}">
                        {{ context.name }}
                        </RouterLink>
                    </td>
                    <td>{{ context.type }}</td>
                    <td>{{ context.host }}</td>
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
import BaseView from './BaseView.vue';
import PaginationBar from '@/components/PaginationBar.vue';
import SearchBar from '/src/components/SearchBar.vue';

export default {
    extends: BaseView,
    components: {
        PaginationBar,
        SearchBar
    },
    data() {
        return {
            entityType: 'context',
            entityLabelKey: 'navigation.Contexts',
            operatorMap: {
                ID: '=', name: '#', contextType: '#', host: '#', partID: '@'
            }
        }
    },
    mounted() {
        this.searchBar = this.$refs.searchBar;
    }
}
</script>
