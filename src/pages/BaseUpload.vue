<script>
import axios from 'axios';
import MetadataInput from '/src/components/MetadataInput.vue';

export default {
    components: {
        MetadataInput
    },
    data() {
        return {
            entityType: '',
            metadataSpecs: [],
            metadata: {},
            isSubmitting: false,
            status: ''
        };
    },
    methods: {
        async fetchMetadataSpecs() {
            const config = {headers: {'Accept-Language': this.$i18n.locale}};
            const url = '/api/' + this.entityType + '/specs/metadata/';
            try {
                const response = await axios.get(url, config);
                this.metadataSpecs = response.data;
                for (const entry of this.metadataSpecs)
                    this.$refs.metadataInput.values[entry.ID] = entry.default;
            } catch (error) {
                console.error('Error fetching metadata', error);
            }
        },
        async validateMetadata() {
            this.metadata = this.$refs.metadataInput.values;
            if (!this.metadata) return false;
            for (const entry of this.metadataSpecs)
            {
                if (entry.mandatory && !this.metadata[entry.ID])
                {
                    alert(this.$t('upload.Missing mandatory field: _entryName_', 
                                  {entryName: entry.name}));
                    return false;
                }
            }
            return true;
        },
        async submit() {}
    }
};
</script>
