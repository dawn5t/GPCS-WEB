<script setup>
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import PageHeader from '@/components/PageHeader.vue';
import PartTypeGlyph from '@/components/PartTypeGlyph.vue';
import '@/assets/HomeView.css';

const router = useRouter();
const query = ref('');
const field = ref('name');
const composing = ref(false);
const types = ['Promoter', 'RBS', 'CDS', 'Terminator'];
function search() {
  if (composing.value) return;
  const value = query.value.trim();
  router.push({ path: '/part', query: value ? { filter: `${field.value}${field.value === 'ID' ? '=' : '#'}${value}` } : {} });
}
</script>

<template>
  <div class="gpcs-home">
    <section class="gpcs-home__search" aria-labelledby="home-search-title">
      <PageHeader :title="$t('home.Search heading')" :description="$t('home.Search description')" eyebrow="Genetic Parts Calibration System" />
      <form class="gpcs-home__form" role="search" @submit.prevent="search">
        <div class="gpcs-field gpcs-home__field-choice">
          <label for="home-field">{{ $t('home.Search field') }}</label>
          <select id="home-field" v-model="field"><option value="name">{{ $t('part.Name') }}</option><option value="ID">{{ $t('part.ID') }}</option></select>
        </div>
        <div class="gpcs-field gpcs-home__query">
          <label id="home-search-title" for="home-query">{{ $t('home.Search parts') }}</label>
          <input id="home-query" v-model="query" type="search" :placeholder="field === 'ID' ? $t('home.ID example') : $t('home.Name example')" @compositionstart="composing = true" @compositionend="composing = false" @keydown.enter="($event.isComposing || composing || $event.keyCode === 229) && $event.preventDefault()" />
        </div>
        <button type="submit" class="gpcs-button gpcs-button--primary">{{ $t('searchBar.Search') }}</button>
      </form>
      <div class="gpcs-home__browse"><RouterLink to="/part">{{ $t('home.All parts') }}</RouterLink><span>{{ $t('home.Search hint') }}</span></div>
    </section>

    <section class="gpcs-home__types" :aria-label="$t('home.Browse by type')">
      <RouterLink v-for="type in types" :key="type" :to="{path:'/part', query:{filter:`functionality#${type}`}}" class="gpcs-home__type">
        <PartTypeGlyph :type="type" />
        <strong>{{ type }}</strong><span>{{ $t(`home.types.${type}`) }}</span>
      </RouterLink>
    </section>

    <section class="gpcs-home__collections" :aria-label="$t('home.Explore data')">
      <RouterLink to="/context"><h2>{{ $t('home.Genetic Contexts') }}</h2><p>{{ $t('home.Genetic Contexts description') }}</p></RouterLink>
      <RouterLink to="/experiment"><h2>{{ $t('home.Experimental Datasets') }}</h2><p>{{ $t('home.Experimental Datasets description') }}</p></RouterLink>
      <RouterLink to="/method"><h2>{{ $t('home.Experimental Methods') }}</h2><p>{{ $t('home.Experimental Methods description') }}</p></RouterLink>
    </section>

    <section class="gpcs-home__reading"><h2>{{ $t('home.Read measurements') }}</h2><p>{{ $t('home.Read measurements description') }}</p><RouterLink to="/part">{{ $t('home.Contribute parts') }}</RouterLink><p class="gpcs-home__contribute-note">{{ $t('home.Contribute hint') }}</p></section>
  </div>
</template>
