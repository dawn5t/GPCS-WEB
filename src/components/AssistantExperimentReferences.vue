<script setup>
defineProps({
  missing: { type: Array, required: true },
  linked: { type: Array, required: true },
  enabledKinds: { type: Array, required: true },
  contextKey: String,
  disabled: Boolean,
})
const emit = defineEmits(['select'])
const referenceKey = item => JSON.stringify([item.kind, item.alias])
const targetRoute = (item, context) => ({ name: item.kind, params: { ID: String(item.objectId) }, query: context ? { context } : {} })
</script>

<template>
  <section v-if="missing.length" aria-labelledby="experiment-missing-reference-title">
    <h5 id="experiment-missing-reference-title">{{ $t('assistant.experimentLinks.missing') }}</h5>
    <ul class="research-assistant__draft-list">
      <li v-for="item in missing" :key="referenceKey(item)">
        <strong>{{ $t('assistant.entryType.' + item.kind) }}</strong>
        <span v-if="item.alias"> {{ item.alias }}</span>
        <p v-if="item.locations.length" class="research-assistant__meta">{{ item.locations.join($t('assistant.experimentLinks.locationSeparator')) }}</p>
        <button v-if="enabledKinds.includes(item.kind)" class="gpcs-button" type="button" :disabled="disabled"
          :data-testid="'experiment-link-missing-' + item.kind" :data-source-alias="item.alias"
          @click="emit('select', item)">{{ $t('assistant.experimentLinks.open.' + item.kind) }}</button>
      </li>
    </ul>
  </section>
  <section v-if="linked.length" aria-labelledby="experiment-linked-reference-title">
    <h5 id="experiment-linked-reference-title">{{ $t('assistant.experimentLinks.linked') }}</h5>
    <ul class="research-assistant__draft-list" data-testid="experiment-linked-references">
      <li v-for="item in linked" :key="referenceKey(item)" :data-source-alias="item.alias">
        <strong>{{ $t('assistant.entryType.' + item.kind) }}</strong>
        <span v-if="item.alias"> {{ item.alias }}</span>
        <div class="research-assistant__upload-actions">
          <RouterLink :to="targetRoute(item, contextKey)">{{ item.objectName }} #{{ item.objectId }}</RouterLink>
          <a v-if="item.reportUrl" :href="item.reportUrl" target="_blank" rel="noopener noreferrer">{{ $t('assistant.upload.report') }}</a>
        </div>
      </li>
    </ul>
  </section>
</template>
