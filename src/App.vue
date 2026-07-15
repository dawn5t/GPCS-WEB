<template>
    <div class="app-shell">
        <header class="app-header">
            <div class="app-brandPanel">
                <RouterLink to="/" class="app-brand">
                    <span class="app-brandMark">GPCS</span>
                    <span class="app-brandText">
                        <span class="app-brandName">Genetic Part Calibration System</span>
                        <span class="app-brandTagline">{{ $t('home.Hero subtitle') }}</span>
                    </span>
                </RouterLink>
            </div>
            <nav class="navigation app-navigation">
                <ul>
                    <li><RouterLink to="/">{{ $t('navigation.Home') }}</RouterLink></li>
                    <li><RouterLink to="/part">{{ $t('navigation.Parts') }}</RouterLink></li>
                    <li><RouterLink to="/context">{{ $t('navigation.Contexts') }}</RouterLink></li>
                    <li><RouterLink to="/experiment">{{ $t('navigation.Experiments') }}</RouterLink></li>
                    <li><RouterLink to="/method">{{ $t('navigation.Methods') }}</RouterLink></li>
                    <li><RouterLink to="/export">{{ $t('navigation.Data export') }}</RouterLink></li>
                    <li><RouterLink to="/search">{{ $t('home.Advanced Search') }}</RouterLink></li>
                    <li class="navigation-locale"><LocaleSwitcher /></li>
                </ul>
            </nav>
        </header>
        <main class="app-main">
            <RouterView />
        </main>
    </div>
</template>

<script>
import LocaleSwitcher from './components/LocaleSwitcher.vue';

export default {
    components: {
        LocaleSwitcher
    }
}
</script>
