<script setup>
defineOptions({ inheritAttrs: false });

defineProps({
    id: { type: String, required: true },
    accept: String,
    filename: String,
    disabled: Boolean,
    multiple: Boolean,
});
const emit = defineEmits(['change']);
</script>

<template>
    <div class="form-fileControl">
        <input v-bind="$attrs" :id="id" class="form-fileControl-input" type="file" :accept="accept"
            :disabled="disabled" :multiple="multiple"
            :aria-describedby="[id + '-status', $attrs['aria-describedby']].filter(Boolean).join(' ')"
            :title="$t('fileUploader.Choose file')" @change="emit('change', $event)" />
        <span class="form-fileControl-button" aria-hidden="true">{{ $t('fileUploader.Choose file') }}</span>
        <span :id="id + '-status'" class="form-fileControl-name" role="status">
            <slot name="status">{{ filename || $t('fileUploader.No file selected') }}</slot>
        </span>
    </div>
</template>

<style scoped>
.form-fileControl {
    position: relative;
    display: flex;
    align-items: center;
    gap: 0.8rem;
    min-width: 0;
    max-width: 100%;
    padding: 0.6rem;
    border: 1px solid var(--color-border-soft);
    border-radius: var(--radius-md);
    background: var(--color-bg-surface);
}

.form-fileControl-input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: pointer;
}

.form-fileControl:focus-within {
    outline: 2px solid var(--color-focus);
    outline-offset: 2px;
}

.form-fileControl-button {
    flex: 0 0 auto;
    padding: 0.45rem 0.75rem;
    border: 1px solid var(--color-border-soft);
    border-radius: var(--radius-sm);
    background: var(--color-bg-subtle);
}

.form-fileControl-name {
    min-width: 0;
    overflow-wrap: anywhere;
    color: var(--color-text-secondary);
}

.form-fileControl-input:disabled {
    cursor: not-allowed;
}

.form-fileControl-input:disabled ~ span {
    opacity: 0.6;
}
</style>
