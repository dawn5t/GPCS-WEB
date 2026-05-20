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
            statusKind: 'info',
            validationErrors: {},
            validationMessage: '',
            item: {}
        };
    },
    methods: {
        resetValidationState() {
            this.validationErrors = {};
            this.validationMessage = '';
        },
        setStatus(message = '', kind = 'info') {
            this.status = message;
            this.statusKind = kind;
        },
        async fetchItem() {
            try {
                const response = await axios.get('/api/' + this.entityType + 
                                                 '/detail/' + this.ID);
                this.item = response.data;
            } catch (error) {
                console.error('Error fetching item:', error);
                this.setStatus(this.$t('update.Failed to load item details'),
                               'error');
                return;
            }
            await this.fetchMetadataSpecs();
        },
        async fetchMetadataSpecs(preserveValues = false) {
            const config = {headers: {'Accept-Language': this.$i18n.locale}};
            const url = '/api/' + this.entityType + '/specs/update/' + this.ID;
            try {
                const response = await axios.get(url, config);
                this.metadataSpecs = response.data;
            } catch (error) {
                console.error('Error fetching metadata', error);
                this.setStatus(this.$t('update.Failed to load metadata specifications'),
                               'error');
                return;
            }
            if (this.metadataInput)
                for (const entry of this.metadataSpecs)
                {
                    if (preserveValues && entry.ID in this.metadataInput.values)
                        continue;
                    this.metadataInput.values[entry.ID] = entry.default;
                }
        },
        validateMetadata() {
            this.resetValidationState();
            if (!(this.metadataInput && this.metadataInput.values))
                return false;

            const metadata = this.metadataInput.values;
            let missingEntry = null;
            for (const entry of this.metadataSpecs)
            {
                if (entry.mandatory && !metadata[entry.ID])
                {
                    this.validationErrors[entry.ID] = true;
                    if (!missingEntry)
                        missingEntry = entry;
                }
            }
            if (!missingEntry)
                return true;

            this.validationMessage = this.$t('upload.Missing mandatory field: _entryName_', 
                                             {entryName: missingEntry.name});
            this.setStatus(this.validationMessage, 'error');
            return false;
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
                    this.setStatus(this.$t('update.Error: _message_', 
                                           {message: response.data.message}),
                                   'error');
                else
                    this.setStatus(this.$t('update.Item updated successfully'),
                                   'success');
            } catch (error) {
                console.error('Error submitting data:', error);
                this.setStatus(this.$t('update.Failed to update the item'),
                               'error');
            } finally {
                this.isSubmitting = false;
            }
        }
    },
    mounted() {
        this.fetchItem();
    },
    watch: {
        '$i18n.locale'(newVal, oldVal) {
            if (newVal === oldVal || !this.metadataInput)
                return;
            this.resetValidationState();
            this.setStatus('');
            this.fetchMetadataSpecs(true);
        }
    }
};
</script>
