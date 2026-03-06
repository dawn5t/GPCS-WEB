<script>
import axios from 'axios';

export default {
    props: {
        ID: String
    },
    data() {
        return {
            entityType: '',
            metadataInput: null,
            metadataSpecs: [],
            isSubmitting: false,
            status: '',
            item: {}
        };
    },
    methods: {
        async fetchItem() {
            try {
                const response = await axios.get('/api/' + this.entityType + 
                                                 '/detail/' + this.ID);
                this.item = response.data;
            } catch (error) {
                console.error('Error fetching item:', error);
                return;
            }
            await this.fetchMetadataSpecs();
        },
        async fetchMetadataSpecs() {
            const config = {headers: {'Accept-Language': this.$i18n.locale}};
            const url = '/api/' + this.entityType + '/specs/update/' + this.ID;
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
        async submit() {
            if (!this.validateMetadata())
                return;
            
            let metadata = [];
            for (const ID in this.metadataInput.values)
                metadata.push({ID: ID, value: this.metadataInput.values[ID]});
            
            this.isSubmitting = true;
            let data = {
                ID: this.ID, 
                metadata: metadata,
                references: this.item.references || []
            };
            try {
                const response = await axios.post('/api/' + this.entityType + 
                                                  '/update', data);
                if (response.data.message.length > 0)
                    this.status = this.$t('update.Error: _message_', 
                                          {message: response.data.message});
                else
                    this.status = this.$t('update.Item updated successfully');
            } catch (error) {
                console.error('Error submitting data:', error);
                this.status = this.$t('update.Failed to update the item');
            } finally {
                this.isSubmitting = false;
            }
            if (this.status)
                alert(this.status);
        }
    },
    mounted() {
        this.fetchItem();
    }
};
</script>
