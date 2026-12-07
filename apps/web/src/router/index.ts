import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router';
import { useRoomStore } from '@/stores/room';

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

/** 这些路由属于「房间内」，彼此跳转时必须保持连接。 */
const ROOM_SCOPED_ROUTE_NAMES = new Set(['room', 'game', 'result']);

/**
 * 离开房间相关页面时主动断开连接。
 *
 * 顶栏的「首页 / 大厅」是普通 RouterLink，不会经过视图里的离开逻辑；
 * 若不断开，服务端会保留这条连接与玩家记录，重新进入时又会新建一条连接，
 * 于是同一个昵称在房间里出现两次（服务端还会把旧连接当成断线重连候选）。
 */
router.beforeEach(async (to, from) => {
  const fromName = typeof from.name === 'string' ? from.name : '';
  if (!ROOM_SCOPED_ROUTE_NAMES.has(fromName)) {
    return true;
  }
  if (ROOM_SCOPED_ROUTE_NAMES.has(String(to.name ?? ''))) {
    return true;
  }
  const roomStore = useRoomStore();
  if (roomStore.room) {
    await roomStore.leaveRoom();
  }
  return true;
});
