<template>
<div class="list-page object-catalog" :aria-busy="listLoading">
    <section class="list-headerCard">
        <PageHeader :title="$t('method.Method')" :eyebrow="$t('navigation.Methods')">
            <p v-if="!listLoading && !loadError" class="list-summary">{{ $t('searchBar.List summary', { count: pagination.itemCount, shown: currentItemCount }) }}</p>
        </PageHeader>
        <div class="list-toolbar">
            <SearchBar ref="searchBar" :searchType="'method'" :defaultField="'name'" 
                       :fields="{ID: 'ID', name: 'Name', date: 'Date', author: 'Author'}" 
                       @submit="search" />
            <div class="list-toolbarAction">
                <RouterLink class="gpcs-button" to="/upload/method" @click.capture="uploadClicked">
                    {{ $t('method.Upload') }}
                </RouterLink>
            </div>
        </div>
    </section>

    <PaginationBar :itemCount="pagination.itemCount" :pageIndex="pageIndex" 
        :pageSize="pageSize" @changed="fetchList" />

    <section class="list-tableSection">
        <p v-if="listLoading" role="status" class="list-emptyState">{{ catalogCopy.loading }}</p>
        <div v-else-if="loadError" role="alert" class="list-errorNotice">
            {{ $t('searchBar.Failed to load results') }}
            <button type="button" @click="fetchList(pageIndex)">{{ catalogCopy.retry }}</button>
        </div>
        <div v-else-if="hasItems" class="table-scroll" tabindex="0" role="region" :aria-label="$t(entityLabelKey)">
            <table class="table-view">
            <thead>
                <tr>
                    <th scope="col">{{ $t('method.ID') }}</th>
                    <th scope="col">{{ $t('method.Name') }}</th>
                    <th scope="col">{{ $t('method.Date') }}</th>
                    <th scope="col">{{ $t('method.Author') }}</th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="method in items" :key="method.ID">
                    <td>
                        <RouterLink :to="{name: 'method', params: {ID: method.ID}}">
                        {{ method.ID }}
                        </RouterLink>
                    </td>
                    <td>
                        <div class="text-wrap-30em">
                            <RouterLink :to="{name: 'method', params: {ID: method.ID}}">
                            {{ method.name }}
                            </RouterLink>
                        </div>
                    </td>
                    <td>{{ method.date }}</td>
                    <td>{{ method.author }}</td>
                </tr>
            </tbody>
            </table>
        </div>
        <div v-else class="list-emptyState">
            {{ $t('searchBar.No items found') }}
        </div>
        <p v-if="resultsMayBeIncomplete" class="list-filterNotice">
            {{ $t('searchBar.Filter results may be incomplete') }}
        </p>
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
            entityType: 'method',
            entityLabelKey: 'navigation.Methods',
            operatorMap: {
                ID: '=', name: '#', date: '@', author: '#'
            }
        }
    },
    mounted() {
        this.searchBar = this.$refs.searchBar;
    }
}
</script>
