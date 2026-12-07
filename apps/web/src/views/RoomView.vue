<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ErrorCode } from '@drawing-party/constants';
import { fetchRooms } from '@/services/http';
import { usePlayerStore } from '@/stores/player';
import { useRoomStore } from '@/stores/room';

const route = useRoute();
const router = useRouter();
const roomStore = useRoomStore();
const playerStore = usePlayerStore();

const passwordInput = ref('');
const needsPassword = ref(false);
const joinError = ref('');
const joining = ref(false);

const routeCode = computed(() => (route.params.code as string) || '');
const displayCode = computed(() => roomStore.roomCode || routeCode.value || '------');
const players = computed(() => roomStore.players);
const settings = computed(() => roomStore.settings);
const selfPlayer = computed(() => roomStore.selfPlayer);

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

/** 若通过 URL 直接进入房间（未建立连接），按房间号从大厅列表定位并加入。 */
async function ensureJoined(): Promise<void> {
  if (roomStore.room) {
    return;
  }
  const code = routeCode.value.trim();
  if (!code) {
    router.replace('/lobby');
    return;
  }
  if (!playerStore.nickname) {
    joinError.value = '请先在首页输入昵称';
    return;
  }

  joining.value = true;
  joinError.value = '';
  try {
    const { rooms } = await fetchRooms();
    const target = rooms.find((room) => room.code === code);
    if (!target) {
      joinError.value = '房间不存在或已结束';
      return;
    }
    if (target.hasPassword && !passwordInput.value) {
      needsPassword.value = true;
      return;
    }
    await roomStore.joinExistingRoom({
      roomId: target.roomId,
      nickname: playerStore.nickname,
      password: passwordInput.value || undefined,
      code: target.code,
    });
    needsPassword.value = false;
  } catch (error) {
    const message = error instanceof Error ? error.message : '加入房间失败';
    joinError.value = message;
    // 优先用服务端错误码判定，避免依赖文案
    const errorCode = (error as { code?: number } | null)?.code;
    if (
      errorCode === ErrorCode.ROOM_PASSWORD_REQUIRED ||
      errorCode === ErrorCode.ROOM_PASSWORD_INVALID ||
      /密码/.test(message)
    ) {
      needsPassword.value = true;
    }
  } finally {
    joining.value = false;
  }
}

async function submitPassword(): Promise<void> {
  await ensureJoined();
}

function toggleReady(): void {
  roomStore.setReady(!selfPlayer.value?.ready);
}

function handleStart(): void {
  roomStore.startGame();
}

async function leaveRoom(): Promise<void> {
  await roomStore.leaveRoom();
  router.push('/lobby');
}

function onSettingsInput(key: 'totalRounds' | 'drawingDurationMs', event: Event): void {
  const target = event.target as HTMLInputElement;
  const value = Number(target.value);
  if (Number.isFinite(value)) {
    roomStore.updateSettings({ [key]: value });
  }
}

// 游戏开始后跳转游戏页。
// 必须同时满足「状态已同步」与「确实不在 WAITING」：首个 patch 到达前 phase 为空，
// 若不加同步判据，刚加入房间就会被误判成"游戏已开始"而直接跳进游戏页。
watch(
  () => [roomStore.isStateSynced, roomStore.phase] as const,
  ([synced, phase]) => {
    if (synced && phase !== 'WAITING') {
      router.push({ name: 'game', params: { code: displayCode.value } });
    }
  },
);

onMounted(ensureJoined);
</script>

<template>
  <section class="room">
    <h2 class="page-title">房间等待</h2>

    <p v-if="joinError" class="form-error">{{ joinError }}</p>

    <!-- 需要密码 -->
    <div v-if="needsPassword" class="card password-card">
      <h3 class="section-title">该房间需要密码</h3>
      <div class="join-row">
        <input v-model="passwordInput" type="password" maxlength="32" placeholder="请输入房间密码" />
        <button :disabled="!passwordInput || joining" @click="submitPassword">进入</button>
      </div>
    </div>

    <template v-else>
      <div class="card room-code-card">
        <span class="muted">房间号</span>
        <span class="code">{{ displayCode }}</span>
        <span class="phase-tag">{{ phaseLabels[roomStore.phase] ?? roomStore.phase }}</span>
      </div>

      <div class="grid">
        <div class="card">
          <h3 class="section-title">玩家 ({{ players.length }})</h3>
          <ul class="player-list">
            <li v-for="player in players" :key="player.id" class="player-item">
              <span class="avatar">{{ player.nickname.slice(0, 1) }}</span>
              <span class="name">
                {{ player.nickname }}
                <span v-if="player.id === roomStore.selfId" class="self-tag">（你）</span>
              </span>
              <span v-if="player.isHost" class="tag">房主</span>
              <span v-else :class="['ready-tag', player.ready ? 'ready' : 'unready']">
                {{ player.ready ? '已准备' : '未准备' }}
              </span>
              <span v-if="!player.online" class="offline">离线</span>
            </li>
          </ul>
        </div>

        <div class="card">
          <h3 class="section-title">房间配置</h3>
          <ul class="config-list">
            <li>
              <span>游戏轮数</span>
              <strong v-if="!roomStore.isHost">{{ settings?.totalRounds ?? '-' }}</strong>
              <input
                v-else
                type="number"
                min="1"
                max="30"
                :value="settings?.totalRounds"
                class="config-input"
                @change="onSettingsInput('totalRounds', $event)"
              />
            </li>
            <li>
              <span>每轮绘画</span>
              <strong>
                {{ settings ? Math.round(settings.drawingDurationMs / 1000) : '-' }} 秒
              </strong>
            </li>
            <li>
              <span>报名时间</span>
              <strong>
                {{ settings ? Math.round(settings.volunteerDurationMs / 1000) : '-' }} 秒
              </strong>
            </li>
            <li>
              <span>人数上限</span><strong>{{ settings?.maxPlayers ?? '-' }}</strong>
            </li>
          </ul>
          <p v-if="roomStore.isHost" class="muted hint">你是房主，可直接修改游戏轮数。</p>
        </div>
      </div>

      <p v-if="roomStore.errorMessage" class="form-error">{{ roomStore.errorMessage }}</p>

      <div class="actions">
        <button class="secondary" @click="leaveRoom">退出房间</button>
        <button
          v-if="!roomStore.isHost"
          :class="selfPlayer?.ready ? 'secondary' : ''"
          @click="toggleReady"
        >
          {{ selfPlayer?.ready ? '取消准备' : '准备' }}
        </button>
        <button v-else :disabled="!roomStore.canStart" @click="handleStart">
          开始游戏
        </button>
      </div>
      <p v-if="roomStore.isHost && !roomStore.canStart" class="muted hint">
        需至少 {{ settings?.minPlayers ?? 2 }} 名玩家且全部准备后可开始。
      </p>
    </template>
  </section>
</template>

<style scoped>
.room {
  max-width: 720px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.room-code-card {
  display: flex;
  align-items: baseline;
  gap: 0.75rem;
}
.phase-tag {
  margin-left: auto;
  font-size: 0.8rem;
  background: #e0e7ff;
  color: #3730a3;
  padding: 0.15rem 0.55rem;
  border-radius: 999px;
}
.code {
  font-size: 1.6rem;
  font-weight: 700;
  letter-spacing: 3px;
}
.grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
}
.section-title {
  margin: 0 0 0.75rem;
  font-size: 1.05rem;
}
.player-list,
.config-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.player-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.avatar {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: #dbeafe;
  color: #1d4ed8;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
}
.name {
  flex: 1;
}
.tag {
  font-size: 0.75rem;
  background: #fef3c7;
  color: #92400e;
  padding: 0.1rem 0.4rem;
  border-radius: 6px;
}
.self-tag {
  color: #2563eb;
  font-size: 0.8rem;
}
.ready-tag {
  font-size: 0.72rem;
  padding: 0.1rem 0.4rem;
  border-radius: 6px;
}
.ready-tag.ready {
  background: #dcfce7;
  color: #15803d;
}
.ready-tag.unready {
  background: #f3f4f6;
  color: #6b7280;
}
.offline {
  font-size: 0.72rem;
  color: #b91c1c;
}
.config-list li {
  display: flex;
  justify-content: space-between;
  align-items: center;
  color: #4b5563;
  font-size: 0.9rem;
}
.config-input {
  width: 72px;
  padding: 0.2rem 0.4rem;
  text-align: right;
}
.actions {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
}
.hint {
  margin: 0;
}
.form-error {
  margin: 0;
  color: #dc2626;
  font-size: 0.85rem;
}
.password-card {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.join-row {
  display: flex;
  gap: 0.5rem;
}
.join-row input {
  flex: 1;
}
@media (max-width: 640px) {
  .grid {
    grid-template-columns: 1fr;
  }
}
</style>
