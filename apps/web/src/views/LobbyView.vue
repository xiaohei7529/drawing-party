<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import type { RoomSummary } from '@drawing-party/protocol';
import { fetchRooms } from '@/services/http';
import { useRoomStore } from '@/stores/room';
import { usePlayerStore } from '@/stores/player';

const router = useRouter();
const roomStore = useRoomStore();
const playerStore = usePlayerStore();

const roomCode = ref('');
const rooms = ref<RoomSummary[]>([]);
const totalPlayers = ref(0);
const loading = ref(false);
const listError = ref('');
let refreshTimer: ReturnType<typeof setInterval> | null = null;

const phaseLabels: Record<string, string> = {
  WAITING: '等待中',
  STARTING: '开始中',
  VOLUNTEER: '报名中',
  WORD_SELECTION: '选词中',
  DRAWING: '游戏中',
  ROUND_RESULT: '结算中',
  NEXT_ROUND: '准备中',
  GAME_FINISHED: '已结束',
  PAUSED: '暂停',
};

async function refreshRooms(): Promise<void> {
  loading.value = true;
  try {
    const result = await fetchRooms();
    rooms.value = result.rooms;
    totalPlayers.value = result.totalPlayers;
    listError.value = '';
  } catch (error) {
    listError.value = error instanceof Error ? error.message : '获取房间列表失败';
  } finally {
    loading.value = false;
  }
}

async function enterRoom(room: RoomSummary, password?: string): Promise<void> {
  if (!playerStore.nickname) {
    router.push('/');
    return;
  }
  // 有密码的房间交给房间页输入密码，避免在大厅静默失败
  if (room.hasPassword && !password) {
    router.push({ name: 'room', params: { code: room.code } });
    return;
  }
  try {
    await roomStore.joinExistingRoom({
      roomId: room.roomId,
      nickname: playerStore.nickname,
      password,
      code: room.code,
    });
    router.push({ name: 'room', params: { code: room.code } });
  } catch (error) {
    listError.value = error instanceof Error ? error.message : '加入房间失败';
  }
}

function handleJoinByCode(): void {
  const matched = rooms.value.find((room) => room.code === roomCode.value.trim());
  if (matched) {
    void enterRoom(matched);
    return;
  }
  if (!playerStore.nickname) {
    router.push('/');
    return;
  }
  router.push({ name: 'room', params: { code: roomCode.value.trim() || undefined } });
}

onMounted(async () => {
  await refreshRooms();
  refreshTimer = setInterval(refreshRooms, 5000);
});

onBeforeUnmount(() => {
  if (refreshTimer) {
    clearInterval(refreshTimer);
  }
});
</script>

<template>
  <section class="lobby">
    <h2 class="page-title">游戏大厅</h2>

    <div class="card toolbar">
      <div class="online">
        在线玩家：<strong>{{ totalPlayers }}</strong>
        <span class="muted"> · 房间 {{ rooms.length }} 个</span>
      </div>
      <div class="join-row">
        <input v-model="roomCode" type="text" maxlength="6" placeholder="输入房间号加入" />
        <button :disabled="!roomCode.trim()" @click="handleJoinByCode">加入</button>
      </div>
    </div>

    <div class="card">
      <div class="list-header">
        <h3 class="section-title">房间列表</h3>
        <button class="secondary small" :disabled="loading" @click="refreshRooms">
          {{ loading ? '刷新中…' : '刷新' }}
        </button>
      </div>

      <p v-if="listError" class="form-error">{{ listError }}</p>

      <ul v-if="rooms.length > 0" class="room-list">
        <li v-for="room in rooms" :key="room.roomId" class="room-item">
          <div>
            <div class="room-code">{{ room.code }}</div>
            <div class="muted">
              {{ room.playerCount }} / {{ room.maxPlayers }} 人 ·
              {{ phaseLabels[room.phase] ?? room.phase }}
              <span v-if="room.hasPassword" class="lock">· 有密码</span>
            </div>
          </div>
          <button class="secondary" @click="enterRoom(room)">进入</button>
        </li>
      </ul>
      <p v-else-if="!loading" class="muted">当前没有可加入的房间，去首页创建一个吧。</p>
    </div>
  </section>
</template>

<style scoped>
.lobby {
  max-width: 720px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.toolbar {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.online {
  font-size: 0.9rem;
  color: #4b5563;
}
.join-row {
  display: flex;
  gap: 0.5rem;
}
.join-row input {
  flex: 1;
}
.section-title {
  margin: 0;
  font-size: 1.05rem;
}
.list-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.75rem;
}
.small {
  padding: 0.3rem 0.65rem;
  font-size: 0.8rem;
}
.room-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.room-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  padding: 0.6rem 0.9rem;
}
.room-code {
  font-weight: 600;
  letter-spacing: 1px;
}
.lock {
  color: #b45309;
}
.form-error {
  margin: 0 0 0.5rem;
  color: #dc2626;
  font-size: 0.85rem;
}
</style>
