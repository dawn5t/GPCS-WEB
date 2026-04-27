<template>
<div class="navigation-page">
    <div class="pagination-summary">
        {{ $t('searchBar.Pagination summary', { page: displayedPageIndex, pages: totalPages, count: itemCount }) }}
    </div>
    <VueAwesomePaginate v-if="visible" 
        :total-items="displayedItemCount" :items-per-page="pageSize" 
        v-model="displayedPageIndex" />
</div>
</template>

<script>
import { VueAwesomePaginate } from 'vue-awesome-paginate';

export default {
    components: {
        VueAwesomePaginate
    }, 
    props: {
        itemCount: Number, 
        pageIndex: Number,
        pageSize: Number
    },
    emits: ['changed'], 
    computed: {
        displayedItemCount() {
            const currentItemCount = this.pageSize * this.displayedPageIndex;
            if (this.itemCount >= currentItemCount)
                return this.itemCount;
            return currentItemCount - this.pageSize + 
                   (this.itemCount > 0 ? this.itemCount : 1) % this.pageSize;
        }, 
        displayedPageIndex: {
            get() {
                return this.pageIndex > 0 ? this.pageIndex : 1;
            },
            set(newVal) {
                this.$emit('changed', newVal);
            }
        },
        visible() {
            return this.itemCount > this.pageSize || this.itemCount == 0;
        },
        totalPages() {
            if (!this.pageSize || this.pageSize < 1)
                return 1;
            return Math.max(1, Math.ceil(this.itemCount / this.pageSize));
        }
    }
}
</script>
