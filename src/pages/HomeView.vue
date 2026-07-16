<template>
  <section class="home-hero">
      <div class="home-heroContent">
          <p class="home-eyebrow">GPCS</p>
          <h2>{{ $t('home.Hero title') }}</h2>
          <p class="home-intro">{{ $t('home.Hero description') }}</p>
      </div>
  </section>

  <section class="menu home-grid">
      <ul>
          <li>
              <RouterLink to="/part" class="home-card">
                  <span class="home-cardLabel">{{ $t('home.Genetic Parts') }}</span>
                  <span class="home-cardDescription">{{ $t('home.Genetic Parts description') }}</span>
              </RouterLink>
          </li>
          <li>
              <RouterLink to="/context" class="home-card">
                  <span class="home-cardLabel">{{ $t('home.Genetic Contexts') }}</span>
                  <span class="home-cardDescription">{{ $t('home.Genetic Contexts description') }}</span>
              </RouterLink>
          </li>
          <li>
              <RouterLink to="/experiment" class="home-card">
                  <span class="home-cardLabel">{{ $t('home.Experimental Datasets') }}</span>
                  <span class="home-cardDescription">{{ $t('home.Experimental Datasets description') }}</span>
              </RouterLink>
          </li>
          <li>
              <RouterLink to="/method" class="home-card">
                  <span class="home-cardLabel">{{ $t('home.Experimental Methods') }}</span>
                  <span class="home-cardDescription">{{ $t('home.Experimental Methods description') }}</span>
              </RouterLink>
          </li>
          <li class="home-gridUtility">
              <RouterLink to="/search" class="home-card home-card-accent">
                  <span class="home-cardLabel">{{ $t('home.Advanced Search') }}</span>
                  <span class="home-cardDescription">{{ $t('home.Advanced Search description') }}</span>
              </RouterLink>
          </li>
          <li class="home-gridUtility">
              <RouterLink to="/export" class="home-card home-card-accent">
                  <span class="home-cardLabel">{{ $t('home.Data Export') }}</span>
                  <span class="home-cardDescription">{{ $t('home.Data Export description') }}</span>
              </RouterLink>
          </li>
      </ul>
  </section>
</template>
