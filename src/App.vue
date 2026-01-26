<template>
    <div class="title">
        <h1>GPCS</h1>
    </div>
    <nav class="navigation">
    <ul>
        <li><RouterLink to="/">{{ $t('navigation.Home') }}</RouterLink></li>
        <li><RouterLink to="/part">{{ $t('navigation.Parts') }}</RouterLink></li>
        <li><RouterLink to="/context">{{ $t('navigation.Contexts') }}</RouterLink></li>
        <li><RouterLink to="/experiment">{{ $t('navigation.Experiments') }}</RouterLink></li>
        <li><RouterLink to="/method">{{ $t('navigation.Methods') }}</RouterLink></li>
        <li><LocaleSwitcher /></li>
    </ul>    
    </nav>
    <main>
      <RouterView />
    </main>
</template>

<script>
import LocaleSwitcher from './components/LocaleSwitcher.vue';

export default {
    components: {
        LocaleSwitcher
    }
}
</script>
