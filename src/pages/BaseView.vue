<script>
import axios from 'axios';

export default {
    data() {
        return {
            entityType: '',
            filter: '',
            items: [], 
            pagination: {itemCount: 0, pageIndex: 1}, 
            pageIndex: 1,
            pageSize: 100,
            searchBar: null
        };
    },
    created() {
        this.fetchList();
    },
    methods: {
        async fetchList(pageIndex = 1) {
        try {
            const response = await axios.get('/api/' + this.entityType + '/view', 
                                            {params: {filter: this.filter, 
                                                    pageIndex: pageIndex, 
                                                    pageSize: this.pageSize}});
            this.items = response.data.items;
            this.pagination = response.data.pagination;
            this.pageIndex = pageIndex;
        } catch (error) {
            console.error('Error fetching items:', error);
        }
        },
        getFilterString() {
            const searchBar = this.searchBar;
            if (!searchBar || !searchBar.searchText)
                return '';
            
            let operator = '=';
            if (searchBar.selectedField in this.operatorMap)
                operator = this.operatorMap[searchBar.selectedField];
            return searchBar.selectedField + operator + searchBar.searchText;
        },
        async search() {
            let filter = this.getFilterString();
            if (this.filter == filter)
                return;
            
            this.filter = filter;
            await this.fetchList(this.pageIndex);
        },
        uploadClicked() {
            if (!this.$requiresLogin('upload'))
            {
                alert('Please log in before uploading.');
                this.$redirectToLogin();
            }
        }
    }
};
</script>
