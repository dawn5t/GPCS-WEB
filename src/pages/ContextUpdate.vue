<template>
<div class="form-page">
    <section class="form-headerCard">
        <div>
            <p class="form-eyebrow">{{ $t('navigation.Contexts') }}</p>
            <h2>{{ $t('update.Update Genetic Context') }}</h2>
        </div>
        <p class="form-summary">{{ $t('update.Form summary') }}</p>
    </section>

    <form class="form-layout" @submit.prevent="submit">
        <div class="form-section form-summaryCard">
            <span class="form-field-label">{{ $t('context.ID') }}</span>
            <span class="form-idBadge">{{ this.ID }}</span>
        </div>
        <div class="form-section">
            <h3>{{ $t('upload.Fill the metadata for the selected file(s)') }}</h3>
            <MetadataInput ref="metadataInput" :specifications="metadataSpecs" 
                :enumerations="metadataEnumerations"
                :validationErrors="validationErrors"
                @mounted="metadataInput = this.$refs.metadataInput"/>
        </div>
        <div class="form-section">
            <h3>{{ $t('context.Reference') }}</h3>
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
