<template>
<div>
    <div class="title-component">
        <h2>{{ $t('upload.Upload Experimental Method') }}</h2>
    </div>

    <div>
        <form @submit.prevent="validate">
            <div class="form-section">
                <h3>{{ $t('upload.Fill the metadata for the selected file(s)') }}:</h3>
                <MetadataInput ref="metadataInput" :specifications="metadataSpecs" />
            </div>
            <div class="form-section">
                <h3>{{ $t('method.Operating steps') }}:</h3>
                <OperationEdit ref="operationEdit" :stepList="operations" 
                    @changed="onOperationChanged" />
            </div>
            <div class="form-section">
                <button class="form-button-submit" type="submit" :disabled="isSubmitting">
                    {{ $t('upload.Submit' ) }}
                </button>
            </div>
        </form>
    </div>

    <div v-if="status">{{ status }}</div>
  </div>
</template>

<script>
import axios from 'axios';
import BaseUpload from './BaseUpload.vue';
import OperationEdit from '@/components/OperationEdit.vue';

export default {
    extends: BaseUpload,
    components: {
        OperationEdit
    },
    data() {
        return {
            entityType: 'method',
            operations: []
        }
    },
    mounted() {
        this.fetchMetadataSpecs('');
    },
    methods: {
        async submit() {
            this.isSubmitting = true;
            
            let metadata = [];
            for (const ID in this.metadata)
                metadata.push({ID: ID, value: this.metadata[ID]});
            
            const data = {
                metadata: metadata, 
                operations: this.operations
            };
            try {
                const response = await axios.post('/api/method/register', data);
                this.status = this.$t('upload.Item uploaded successfully');
            } catch (error) {
                console.error('Error submitting data:', error);
                this.status = this.$t('upload.Failed to upload the item');
            } finally {
                this.isSubmitting = false;
            }
            if (this.status)
                alert(this.status);
        },
        onOperationChanged() {
            this.operations = this.$refs.operationEdit.stepList;
        }
    }
}
</script>
