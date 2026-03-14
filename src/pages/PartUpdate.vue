<template>
<div>
    <div class="title-component">
        <h2>{{ $t('update.Update Genetic Part') }}</h2>
    </div>

    <form @submit.prevent="submit">
        <div>
            <span>{{ $t('part.ID') }}: </span>
            <span>{{ this.ID }}</span>
        </div>
        <MetadataInput ref="metadataInput" :specifications="metadataSpecs" 
            :enumerations="metadataEnumerations" 
            @mounted="metadataInput = this.$refs.metadataInput"/>
        <div>
            <div>{{ $t('part.Reference') }}: </div>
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
            entityType: 'part', 
            metadataEnumerations: {
                2: [// Part functionality
                    {
                        nameString: 'part.functionalities.Promoter',
                        value: 'Promoter'
                    },
                    {
                        nameString: 'part.functionalities.Ribosome binding site',
                        value: 'RBS'
                    },
                    {
                        nameString: 'part.functionalities.Coding sequence',
                        value: 'CDS'
                    },
                    {
                        nameString: 'part.functionalities.Terminator',
                        value: 'Terminator'
                    }
                ]
            }
        };
    }
};
</script>
