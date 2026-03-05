<script>
import axios from 'axios';

export default {
    data() {
        return {
            entityType: '',
            metadataInput: null,
            metadataSpecs: [],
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
            } catch (error) {
                console.error('Error fetching metadata', error);
                return;
            }
            if (this.metadataInput)
                for (const entry of this.metadataSpecs)
                    this.metadataInput.values[entry.ID] = entry.default;
        },
        validateMetadata() {
            if (!(this.metadataInput && this.metadataInput.values))
                return false;
            
            const metadata = this.metadataInput.values;
            for (const entry of this.metadataSpecs)
            {
                if (entry.mandatory && !metadata[entry.ID])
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
