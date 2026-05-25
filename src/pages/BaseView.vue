<script>
import axios from 'axios';

export default {
    data() {
        return {
            entityType: '',
            entityLabelKey: '',
            extraParameters: {},
            filter: '',
            items: [], 
            pagination: {itemCount: 0, pageIndex: 1}, 
            pageIndex: 1,
            pageSize: 100,
            fetchSequence: 0,
            searchBar: null
        };
    },
    created() {
        this.fetchList();
    },
    methods: {
        async fetchList(pageIndex = 1) {
            const requestSequence = ++this.fetchSequence;
            let params = {
                filter: this.filter, 
                pageIndex: pageIndex, 
                pageSize: this.pageSize
            };
            if (this.extraParameters)
                params = {...params, ...this.extraParameters};

            const url = '/api/' + this.entityType + '/view';
            try {
                const response = await axios.get(url, {params: params});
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
            this.pageIndex = 1;
            await this.fetchList(this.pageIndex);
        },
        uploadClicked() {
            if (!this.$requiresLogin('upload'))
            {
                alert('Please log in before uploading.');
                this.$redirectToLogin();
            }
        }
    },
    computed: {
        hasItems() {
            return this.items.length > 0;
        },
        currentItemCount() {
            return this.items.length;
        }
    }
};
</script>
