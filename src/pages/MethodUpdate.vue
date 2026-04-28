<template>
<div class="form-page">
    <section class="form-headerCard">
        <div>
            <p class="form-eyebrow">{{ $t('navigation.Methods') }}</p>
            <h2>{{ $t('update.Update Experimental Method') }}</h2>
        </div>
        <p class="form-summary">{{ $t('update.Form summary') }}</p>
    </section>

    <form class="form-layout" @submit.prevent="submit">
        <div class="form-section form-summaryCard">
            <span class="form-field-label">{{ $t('method.ID') }}</span>
            <span class="form-idBadge">{{ this.ID }}</span>
        </div>
        <div class="form-section">
            <h3>{{ $t('upload.Fill the metadata for the selected file(s)') }}</h3>
            <MetadataInput ref="metadataInput" :specifications="metadataSpecs"
                :validationErrors="validationErrors"
                @mounted="metadataInput = this.$refs.metadataInput"/>
        </div>
        <div class="form-section">
            <h3>{{ $t('method.Operating steps') }}</h3>
            <OperationEdit v-model:stepList="this.item.operations" />
        </div>
        <div class="form-section">
            <h3>{{ $t('method.Reference') }}</h3>
            <ReferenceListEdit v-model="this.item.references" />
        </div>
        <div v-if="status" class="form-status" :class="'form-status-' + statusKind">
            {{ status }}
        </div>
        <div class="buttonGroup">
            <button type="button" @click="this.$router.back()">
                << {{ $t('navigation.Back') }}
            </button>
            <button type="submit" :disabled="isSubmitting">
                {{ $t('update.Submit') }}
            </button>
        </div>
    </form>
</div>
</template>

<script>
import axios from 'axios';
import BaseUpdate from './BaseUpdate.vue';
import MetadataInput from '@/components/MetadataInput.vue';
import OperationEdit from '@/components/OperationEdit.vue';
import ReferenceListEdit from '@/components/ReferenceListEdit.vue';

export default {
    extends: BaseUpdate, 
    components: {
        OperationEdit,
        MetadataInput,
        ReferenceListEdit
    },
    data() {
        return {
            entityType: 'method'
        };
    },
    methods: {
        async submit() {
            if (!this.validateMetadata())
                return;
            this.isSubmitting = true;
            
            let metadata = [];
            for (const ID in this.metadataInput.values)
                metadata.push({ID: ID, value: this.metadataInput.values[ID]});
            
            let data = {
                ID: this.ID, 
                metadata: metadata, 
                operations: this.item.operations, 
                references: this.item.references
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
    }
};
</script>
