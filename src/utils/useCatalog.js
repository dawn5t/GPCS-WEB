import { computed, nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { createCatalogResource } from './catalogResource.js';
import { normalizeCatalogQuery, buildCatalogQuery } from './catalogRouteState.js';
import { setCatalogReady } from './catalogNavigation.js';
import { catalogDataContext } from '../auth.js';
import { gpcsRelationshipSession } from './gpcsRelationshipSession.js';

/** Route and page-session lifetime shared by all four catalogs. */
export function useCatalog(entity) {
  const route = useRoute(), router = useRouter(), path = `/${entity}`;
  const query = ref(normalizeCatalogQuery(route.query));
  const resource = createCatalogResource(entity);
  let key = '', pending;
  function load(refresh = false) {
    if (route.path !== path) return;
    const next = normalizeCatalogQuery(route.query), nextKey = JSON.stringify(next);
    if (!refresh && key === nextKey && resource.state.loading) return pending;
    query.value = next; key = nextKey;
    pending = resource.load(next, { refresh }).then(nextTick);
    setCatalogReady(pending);
    return pending;
  }
  function update(changes) {
    const next = buildCatalogQuery({ ...query.value, ...changes });
    if (JSON.stringify(next) === JSON.stringify(buildCatalogQuery(query.value))) return load(true);
    return router.push({ path, query: next });
  }
  function invalidate() { resource.invalidate(); gpcsRelationshipSession.reset(); key = ''; }
  function leave() { resource.cancel(); key = ''; }
  watch(() => route.fullPath, () => {
    if (/^\/(upload|update|calibrate)\//.test(route.path)) invalidate();
    load();
  });
  watch(catalogDataContext, () => { invalidate(); load(); });
  onMounted(load); onActivated(load); onDeactivated(leave); onBeforeUnmount(leave);
  return { query, result: resource.state, update, reload: () => load(true), invalidate,
    hasNext: computed(() => query.value.page * query.value.pageSize < (resource.state.total ?? 0)) };
}
