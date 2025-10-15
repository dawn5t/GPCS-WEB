<template>
    <div class="title">
        <h1>GPCS</h1>
    </div>
    <nav class="navigation">
    <ul>
        <li><RouterLink to="/">Home</RouterLink></li>
        <li><RouterLink to="/part">Parts</RouterLink></li>
        <li><RouterLink to="/context">Contexts</RouterLink></li>
        <li><RouterLink to="/experiment">Experiments</RouterLink></li>
    </ul>    
    </nav>
    <main>
      <RouterView />
    </main>
</template>
