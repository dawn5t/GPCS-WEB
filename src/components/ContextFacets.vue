<script setup>
import axios from 'axios';
import { computed, onActivated, onBeforeUnmount, onDeactivated, ref, watch } from 'vue';
import { contextTypeOptions } from '@/utils/contextTypeOptions.js';
import { useRoute } from 'vue-router';
import { catalogDataContext } from '@/auth.js';
const props = defineProps({ query: Object });
const emit = defineEmits(['apply']);
const route = useRoute();
const options = ref(null), loading = ref(false), error = ref(false), open = ref(false);
const hosts = ref([]), types = ref([]);
const typeOptions = computed(() => contextTypeOptions(options.value?.types, types.value));
let controller;
watch(() => props.query, value => { hosts.value = [...(value.hosts || [])]; types.value = [...(value.types || [])]; }, {immediate: true});
async function load() {
  if (options.value || loading.value) return;
  const request = new AbortController(); controller = request;
  loading.value = true; error.value = false;
  try {
    const {data} = await axios.get('/api/context/facets', {signal: request.signal, timeout: 15000});
    if (!request.signal.aborted) {
      if (!Array.isArray(data.hosts) || !Array.isArray(data.types)) throw new Error('Invalid facets');
      options.value = data;
    }
  } catch (e) { if (!request.signal.aborted) error.value = true; }
  finally { if (controller === request) { loading.value = false; controller = null; } }
}
function cancel() { controller?.abort(); controller = null; loading.value = false; }
function invalidate() { cancel(); options.value = null; if (open.value && route.path === '/context') load(); }
watch(catalogDataContext, invalidate);
watch(() => route.path, path => { if (/^\/(upload|update)\/context/.test(path)) invalidate(); });
onBeforeUnmount(cancel); onDeactivated(cancel);
onActivated(() => { if (open.value) load(); });
</script>
<template>
  <details class="catalog-facets" @toggle="open = $event.target.open; if (open) load()">
    <summary>{{ $t('catalogQuery.Host and type') }}</summary>
    <p v-if="loading" role="status">{{ $t('catalog.Loading') }}</p>
    <p v-else-if="error" role="alert">{{ $t('searchBar.Failed to load results') }} <button class="gpcs-button" @click="load">{{ $t('catalog.Retry') }}</button></p>
    <form v-else-if="options" @submit.prevent="emit('apply', {hosts, types, page: 1})">
      <fieldset><legend>{{ $t('context.Filter by type') }}</legend><div class="catalog-facet-options">
        <label v-for="type in typeOptions" :key="type"><input type="checkbox" v-model="types" :value="type" />{{ $te('context.types.' + type) ? $t('context.types.' + type) : type }}</label>
      </div></fieldset>
      <fieldset><legend>{{ $t('context.Filter by host') }}</legend><div class="catalog-facet-options">
        <label v-for="host in options.hosts" :key="host"><input type="checkbox" v-model="hosts" :value="host" />{{ host }}</label>
      </div></fieldset>
      <button class="gpcs-button" type="submit">{{ $t('catalog.Apply filters') }}</button>
    </form>
  </details>
</template>
