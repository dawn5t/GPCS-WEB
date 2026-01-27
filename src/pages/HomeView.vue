<template>
  <div class="menu">
      <ul>
          <li><RouterLink to="/part">{{ $t('home.Genetic Parts') }}</RouterLink></li>
          <li><RouterLink to="/context">{{ $t('home.Genetic Contexts') }}</RouterLink></li>
          <li><RouterLink to="/experiment">{{ $t('home.Experimental Datasets') }}</RouterLink></li>
          <li><RouterLink to="/experiment">{{ $t('home.Experimental Methods') }}</RouterLink></li>
      </ul>
  </div>
</template>
