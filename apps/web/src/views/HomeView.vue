<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { usePlayerStore } from '@/stores/player';
import { useRoomStore } from '@/stores/room';
import { fetchHealth } from '@/services/http';

const router = useRouter();
const playerStore = usePlayerStore();
const roomStore = useRoomStore();

const nickname = ref(playerStore.nickname);
const joinCode = ref('');
const createPassword = ref('');
const showPasswordInput = ref(false);
const busy = ref(false);
const formError = ref('');
const healthState = ref<'checking' | 'ok' | 'degraded' | 'down'>('checking');
const healthVersion = ref('');

async function probeHealth(): Promise<void> {
  healthState.value = 'checking';
  try {
    const health = await fetchHealth();
    healthVersion.value = health.version;
    healthState.value = health.status === 'ok' ? 'ok' : 'degraded';
  } catch {
    healthState.value = 'down';
  }
}

function persistNickname(): boolean {
  playerStore.setNickname(nickname.value);
  return playerStore.nickname.length > 0;
}

async function handleCreate(): Promise<void> {
  if (!persistNickname()) {
    formError.value = '请输入昵称';
    return;
  }
  busy.value = true;
  formError.value = '';
  try {
    const createdRoom = await roomStore.createNewRoom(
      playerStore.nickname,
      showPasswordInput.value ? createPassword.value : undefined,
    );
    router.push({ name: 'room', params: { code: createdRoom.state.code as string } });
  } catch (error) {
    formError.value = error instanceof Error ? error.message : '创建房间失败';
  } finally {
    busy.value = false;
  }
}

function handleJoin(): void {
  if (!persistNickname()) {
    formError.value = '请输入昵称';
    return;
  }
  router.push({ name: 'room', params: { code: joinCode.value || undefined } });
}

onMounted(probeHealth);
</script>

<template>
  <section class="home">
    <div class="hero">
      <h1 class="logo">画个痛快</h1>
      <p class="subtitle">Drawing Party · 多人实时你画我猜</p>
    </div>

    <div class="card home-card">
      <label class="field-label" for="nickname">昵称</label>
      <input
        id="nickname"
        v-model="nickname"
        type="text"
        maxlength="20"
        placeholder="请输入你的昵称"
      />

      <div class="actions">
        <button :disabled="!nickname.trim() || busy" @click="handleCreate">
          {{ busy ? '创建中…' : '创建房间' }}
        </button>
      </div>

      <label class="password-toggle">
        <input v-model="showPasswordInput" type="checkbox" />
        <span>设置房间密码</span>
      </label>
      <input
        v-if="showPasswordInput"
        v-model="createPassword"
        type="password"
        maxlength="32"
        placeholder="房间密码（可选）"
      />

      <div class="join-row">
        <input v-model="joinCode" type="text" maxlength="6" placeholder="房间号" />
        <button class="secondary" :disabled="!nickname.trim()" @click="handleJoin">加入房间</button>
      </div>

      <p v-if="formError" class="form-error">{{ formError }}</p>
    </div>

    <div class="card status-card">
      <span class="status-label">后端状态：</span>
      <span :class="['status-dot', healthState]"></span>
      <span class="status-text">
        <template v-if="healthState === 'checking'">检测中…</template>
        <template v-else-if="healthState === 'ok'">正常 (v{{ healthVersion }})</template>
        <template v-else-if="healthState === 'degraded'">数据库未连接</template>
        <template v-else>无法连接后端</template>
      </span>
      <button class="secondary refresh" @click="probeHealth">刷新</button>
    </div>

    <details class="card rules">
      <summary>游戏规则</summary>
      <ul>
        <li>每轮玩家自愿报名成为画师，系统选出 1 名画师。</li>
        <li>画师从 3 个候选词中选 1 个，用画布作画，其他人抢答。</li>
        <li>按猜中顺序获得积分，画师因他人猜中额外加分。</li>
        <li>多轮结束后按总积分排名。</li>
      </ul>
    </details>
  </section>
</template>

<style scoped>
.home {
  max-width: 520px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.hero {
  text-align: center;
  padding: 1.5rem 0 0.5rem;
}
.logo {
  font-size: 2.4rem;
  margin: 0;
  color: #1f2937;
}
.subtitle {
  color: #6b7280;
  margin: 0.5rem 0 0;
}
.home-card {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.field-label {
  font-size: 0.875rem;
  font-weight: 600;
}
.actions {
  display: flex;
}
.actions button {
  flex: 1;
}
.join-row {
  display: flex;
  gap: 0.5rem;
}
.join-row input {
  flex: 1;
}
.status-card {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.9rem;
}
.status-label {
  color: #6b7280;
}
.status-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #9ca3af;
}
.status-dot.ok {
  background: #10b981;
}
.status-dot.degraded {
  background: #f59e0b;
}
.status-dot.down {
  background: #ef4444;
}
.refresh {
  margin-left: auto;
  padding: 0.35rem 0.75rem;
  font-size: 0.8rem;
}
.password-toggle {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.85rem;
  color: #4b5563;
}
.password-toggle input {
  width: auto;
}
.form-error {
  margin: 0;
  color: #dc2626;
  font-size: 0.85rem;
}
.rules summary {
  cursor: pointer;
  font-weight: 600;
}
.rules ul {
  margin: 0.75rem 0 0;
  padding-left: 1.1rem;
  color: #4b5563;
  font-size: 0.9rem;
  line-height: 1.7;
}
</style>
