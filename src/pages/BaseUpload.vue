<script>
import axios from 'axios';

export default {
    data() {
        return {
            entityType: '',
            metadataInput: null,
            metadataSpecs: [],
            isSubmitting: false,
            status: '',
            statusKind: 'info',
            validationErrors: {},
            validationMessage: ''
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
        async fetchMetadataSpecs(preserveValues = false) {
            const config = {headers: {'Accept-Language': this.$i18n.locale}};
            const url = '/api/' + this.entityType + '/specs/metadata/';
            try {
                const response = await axios.get(url, config);
                this.metadataSpecs = response.data;
            } catch (error) {
                console.error('Error fetching metadata', error);
                this.setStatus(this.$t('upload.Failed to load metadata specifications'),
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
        async submit() {}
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
