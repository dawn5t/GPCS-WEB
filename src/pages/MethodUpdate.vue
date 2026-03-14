<template>
<div>
    <div class="title-component">
        <h2>{{ $t('update.Update Experimental Method') }}</h2>
    </div>

    <form @submit.prevent="submit">
        <div>
            <span>{{ $t('method.ID') }}: </span>
            <span>{{ this.ID }}</span>
        </div>
        <MetadataInput ref="metadataInput" :specifications="metadataSpecs" 
            @mounted="metadataInput = this.$refs.metadataInput"/>
        <div>
            <div>{{ $t('method.Operating steps') }}:</div>
            <OperationEdit v-model:stepList="this.item.operations" />
        </div>
        <div>
            <div>{{ $t('method.Reference') }}: </div>
            <ReferenceListEdit v-model="this.item.references" />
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

    <div v-if="status">{{ status }}</div>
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
    }
};
</script>
