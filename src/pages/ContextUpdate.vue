<template>
<div class="form-page object-form-page">
    <PageHeader :eyebrow="$t('navigation.Contexts')" :title="$t('update.Update Genetic Context')"
                :description="formText('Edit metadata, then save and confirm the current record.', '编辑元数据，保存后确认当前记录。')" />
    <FormFeedback :loading="formLoading" :loadError="loadError" :status="status" :statusKind="statusKind"
                  :errors="errorLinks" :busy="isSubmitting" @retry="retryLoad" @focus-error="focusError"
                  :readbackError="readbackError" :readbackLoading="readbackLoading" @retry-readback="retryReadback" />

    <form class="form-layout" novalidate @submit.prevent="submit">
        <fieldset class="object-form-fields" :disabled="formBusy || !formReady">
        <div class="form-section form-summaryCard">
            <span class="form-field-label">{{ $t('context.ID') }}</span>
            <span class="form-idBadge">{{ this.ID }}</span>
        </div>
        <div class="form-section">
            <h2>{{ $t('upload.Fill the metadata for the selected file(s)') }}</h2>
            <MetadataInput ref="metadataInput" :specifications="metadataSpecs" 
                :enumerations="metadataEnumerations"
                :validationErrors="validationErrors"
                @mounted="metadataInput = this.$refs.metadataInput"/>
        </div>
        <div class="form-section">
            <h2>{{ $t('context.Reference') }}</h2>
            <ReferenceListEdit v-model="this.item.references" />
        </div>
        </fieldset>
        <section class="form-section object-form-submit">
            <h2>{{ formText('Save and confirm', '保存并确认') }}</h2>
            <p>{{ formText('Saving sends your metadata and references to the server. The current record is then read back for confirmation.', '保存会将元数据和参考文献发送到服务器，随后回读当前记录以确认状态。') }}</p>
            <p v-if="readbackItem">{{ formText('Read back record', '已回读记录') }}: {{ readbackItem.ID ?? ID }}<span v-if="readbackItem.name"> — {{ readbackItem.name }}</span></p>

        </section>
        <div class="buttonGroup">
            <button type="button" @click="this.$router.back()">
                {{ $t('navigation.Back') }}
            </button>
            <button type="submit" :disabled="formBusy || !formReady">
                {{ isSubmitting ? formText('Submitting…', '正在提交…') : $t('update.Submit') }}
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
                        nameString: 'context.types.translation',
                        value: 'translation'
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
