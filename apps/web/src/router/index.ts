import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';

const routes: RouteRecordRaw[] = [
  { path: '/', name: 'home', component: () => import('@/views/HomeView.vue') },
  { path: '/lobby', name: 'lobby', component: () => import('@/views/LobbyView.vue') },
  { path: '/room/:code?', name: 'room', component: () => import('@/views/RoomView.vue') },
  { path: '/game/:code?', name: 'game', component: () => import('@/views/GameView.vue') },
  { path: '/result', name: 'result', component: () => import('@/views/ResultView.vue') },
  { path: '/:pathMatch(.*)*', redirect: '/' },
];

export const router = createRouter({
  history: createWebHistory(),
  routes,
});
