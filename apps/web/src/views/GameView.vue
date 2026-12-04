<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useRoomStore } from '@/stores/room';

const route = useRoute();
const router = useRouter();
const roomStore = useRoomStore();

const routeCode = computed(() => (route.params.code as string) || '');
const roomCode = computed(() => roomStore.roomCode || routeCode.value || '------');
const players = computed(() => roomStore.players);
const guess = ref('');

const colors = ['#1f2937', '#ef4444', '#f59e0b', '#10b981', '#2563eb', '#8b5cf6'];
const activeColor = ref(colors[0] ?? '#1f2937');
const brushWidth = ref(4);

const phaseLabels: Record<string, string> = {
  WAITING: '等待中',
  STARTING: '开始中',
  VOLUNTEER: '报名中',
  WORD_SELECTION: '选词中',
  DRAWING: '绘画中',
  ROUND_RESULT: '结算中',
  NEXT_ROUND: '准备下一轮',
  GAME_FINISHED: '已结束',
  PAUSED: '暂停',
  ABORTED: '已中止',
};

/** 依赖房间连接：直接访问 /game 且无连接时回到房间页。 */
onMounted(() => {
  if (!roomStore.room) {
    router.replace({ name: 'room', params: { code: routeCode.value || undefined } });
  }
});
</script>

<template>
  <section class="game">
    <div class="card topbar">
      <div>房间 <strong>{{ roomCode }}</strong></div>
      <div>
        第 <strong>{{ roomStore.phase === 'WAITING' ? 0 : 1 }}</strong> /
        {{ roomStore.settings?.totalRounds ?? '-' }} 轮
      </div>
      <div>
        倒计时 <strong>{{ roomStore.settings ? roomStore.settings.drawingDurationMs / 1000 : '-' }}</strong>s
      </div>
      <div>当前画师：<strong>--</strong></div>
      <div class="phase">阶段：{{ phaseLabels[roomStore.phase] ?? roomStore.phase }}</div>
    </div>

    <div class="game-grid">
      <div class="card canvas-wrap">
        <div class="toolbar">
          <div class="colors">
            <button
              v-for="color in colors"
              :key="color"
              class="swatch"
              :class="{ active: activeColor === color }"
              :style="{ background: color }"
              @click="activeColor = color"
            ></button>
          </div>
          <input v-model.number="brushWidth" type="range" min="1" max="24" class="range" />
          <button class="secondary small">撤销</button>
          <button class="secondary small">橡皮</button>
          <button class="secondary small">清空</button>
        </div>
        <canvas class="canvas" width="800" height="500"></canvas>
        <p class="muted">Canvas 绘画同步将在 P3 实现，此处为占位画布。</p>
      </div>

      <aside class="card side">
        <h3 class="section-title">玩家 ({{ players.length }})</h3>
        <ul class="player-list">
          <li v-for="player in players" :key="player.id">
            <span class="dot" :class="{ artist: player.isHost }"></span>
            {{ player.nickname }}
            <span v-if="player.id === roomStore.selfId" class="self">（你）</span>
          </li>
        </ul>
        <h3 class="section-title">猜词</h3>
        <div class="guess-row">
          <input v-model="guess" type="text" placeholder="输入你的答案" />
          <button>提交</button>
        </div>
        <p class="muted">猜词判定将在 P4 实现。</p>
        <h3 class="section-title">报名</h3>
        <button class="secondary">我要当画师</button>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.game {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.topbar {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  font-size: 0.9rem;
  align-items: center;
}
.phase {
  margin-left: auto;
  color: #6b7280;
}
.game-grid {
  display: grid;
  grid-template-columns: 2fr 1fr;
  gap: 1rem;
}
.toolbar {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-bottom: 0.75rem;
}
.colors {
  display: flex;
  gap: 0.35rem;
}
.swatch {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  padding: 0;
  border: 2px solid transparent;
}
.swatch.active {
  border-color: #111827;
  outline: 2px solid #111827;
}
.range {
  width: 120px;
}
.small {
  padding: 0.35rem 0.6rem;
  font-size: 0.8rem;
}
.canvas {
  width: 100%;
  height: auto;
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  touch-action: none;
}
.side {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.section-title {
  margin: 0.5rem 0 0.25rem;
  font-size: 1rem;
}
.player-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  font-size: 0.9rem;
}
.dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #9ca3af;
  margin-right: 0.4rem;
}
.dot.artist {
  background: #f59e0b;
}
.self {
  color: #2563eb;
  font-size: 0.8rem;
}
.guess-row {
  display: flex;
  gap: 0.5rem;
}
.guess-row input {
  flex: 1;
}
@media (max-width: 900px) {
  .game-grid {
    grid-template-columns: 1fr;
  }
}
</style>
