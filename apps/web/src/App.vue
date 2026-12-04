<script setup lang="ts">
import { RouterLink, RouterView } from 'vue-router';
</script>

<template>
  <div class="app-shell">
    <header class="app-header">
      <RouterLink to="/" class="brand">画个痛快 <span>Drawing Party</span></RouterLink>
      <nav class="app-nav">
        <RouterLink to="/">首页</RouterLink>
        <RouterLink to="/lobby">大厅</RouterLink>
      </nav>
    </header>
    <main class="app-main">
      <RouterView />
    </main>
  </div>
</template>

<style scoped>
.app-shell {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}
.app-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.75rem 1.25rem;
  background: #1f2937;
  color: #f9fafb;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.brand {
  font-weight: 700;
  font-size: 1.15rem;
  color: #fbbf24;
  text-decoration: none;
}
.brand span {
  font-size: 0.75rem;
  color: #9ca3af;
  font-weight: 400;
}
.app-nav {
  display: flex;
  gap: 1rem;
}
.app-nav a {
  color: #e5e7eb;
  text-decoration: none;
  font-size: 0.9rem;
}
.app-nav a.router-link-active {
  color: #fbbf24;
}
.app-main {
  flex: 1;
  padding: 1.25rem;
}
</style>
