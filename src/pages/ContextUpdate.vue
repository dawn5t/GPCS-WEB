<template>
<div>
    <div class="title-component">
        <h2>{{ $t('update.Update Experimental Dataset') }}</h2>
    </div>

    <form @submit.prevent="submit">
        <div>
            <span>{{ $t('experiment.ID') }}: </span>
            <span>{{ this.ID }}</span>
        </div>
        <MetadataInput ref="metadataInput" :specifications="metadataSpecs" 
            :enumerations="metadataEnumerations" 
            @mounted="metadataInput = this.$refs.metadataInput"/>
        <div>
            <div>{{ $t('context.Reference') }}: </div>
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
import BaseUpdate from './BaseUpdate.vue';
import MetadataInput from '@/components/MetadataInput.vue';
import ReferenceListEdit from '@/components/ReferenceListEdit.vue';

export default {
    extends: BaseUpdate, 
    components: {
        MetadataInput,
        ReferenceListEdit
    },
    data() {
        return {
            entityType: 'context',
            metadataEnumerations: {
                3: [// Context type
                    {
                        nameString: 'context.types.replication',
                        value: 'replication'
                    },
                    {
                        nameString: 'context.types.transcription',
                        value: 'transcription'
                    },
                    {
                        nameString: 'context.types.tranlsation',
                        value: 'tranlsation'
                    },
                    {
                        nameString: 'context.types.other',
                        value: 'other'
                    }
                ]
            }
        };
    }
};
</script>
