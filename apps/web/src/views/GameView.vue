<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useRoomStore } from '@/stores/room';

const route = useRoute();
const router = useRouter();
const roomStore = useRoomStore();

const routeCode = computed(() => (route.params.code as string) || '');
const roomCode = computed(() => roomStore.roomCode || routeCode.value || '------');
const players = computed(() => roomStore.players);
/** 画师昵称：优先取玩家列表中的名字，避免只显示占位文案。 */
const artistNickname = computed(() => {
  if (!roomStore.artistId) {
    return '';
  }
  return players.value.find((player) => player.id === roomStore.artistId)?.nickname ?? '';
});
/** 轮次上限：整局开始后由同步状态提供，未开始时回退到房间配置。 */
const totalRounds = computed(() => roomStore.totalRounds || roomStore.settings?.totalRounds || 0);
const guess = ref('');

const colors = ['#1f2937', '#ef4444', '#f59e0b', '#10b981', '#2563eb', '#8b5cf6'];
const activeColor = ref(colors[0] ?? '#1f2937');
const brushWidth = ref(4);

const phaseLabels: Record<string, string> = {
  WAITING: '等待中',
  STARTING: '游戏即将开始',
  VOLUNTEER: '画师报名中',
  WORD_SELECTION: '画师选词中',
  DRAWING: '绘画中',
  ROUND_RESULT: '本轮结算',
  NEXT_ROUND: '准备下一轮',
  GAME_FINISHED: '游戏结束',
  PAUSED: '已暂停',
  ABORTED: '已中止',
  CLOSED: '已关闭',
};

/** 按状态推导每个玩家在本轮的角色标签。 */
function playerTag(playerId: string): string {
  if (playerId === roomStore.artistId) {
    return '画师';
  }
  const player = players.value.find((entry) => entry.id === playerId);
  if (player?.ready && roomStore.phase === 'VOLUNTEER' && roomStore.volunteers.includes(playerId)) {
    return '已报名';
  }
  return '';
}

function submitGuess(): void {
  const answer = guess.value.trim();
  if (!answer) {
    return;
  }
  roomStore.submitAnswer(answer);
  guess.value = '';
}

function toggleVolunteer(): void {
  if (roomStore.isVolunteer) {
    roomStore.cancelVolunteer();
  } else {
    roomStore.volunteer();
  }
}

function chooseWord(word: string): void {
  roomStore.selectWord(word);
}

/** 结算页依赖 store 里的排名，因此只在离开游戏时断开，跳转结算时保持连接。 */
function goToResult(): void {
  router.push('/result');
}

/** 直接访问 /game 且没有房间连接时，回到房间页重新建立连接。 */
onMounted(() => {
  if (!roomStore.room) {
    router.replace({ name: 'room', params: { code: routeCode.value || undefined } });
  }
});

// 轮次切换时清空上一轮的输入与提示
watch(
  () => roomStore.phase,
  () => {
    guess.value = '';
    roomStore.answerFeedback = '';
  },
);
</script>

<template>
  <section class="game">
    <div class="card topbar">
      <div>房间 <strong>{{ roomCode }}</strong></div>
      <div>
        第 <strong>{{ roomStore.roundNumber }}</strong> / {{ totalRounds || '-' }} 轮
      </div>
      <div>
        倒计时 <strong>{{ roomStore.remainingSeconds }}</strong>s
      </div>
      <div>
        画师：<strong>{{ artistNickname || '待定' }}</strong>
      </div>
      <div class="phase">{{ phaseLabels[roomStore.phase] ?? roomStore.phase }}</div>
    </div>

    <!-- 报名阶段 -->
    <div v-if="roomStore.phase === 'VOLUNTEER'" class="card action-card">
      <h3 class="section-title">谁想当画师？</h3>
      <p class="muted">
        已有 {{ roomStore.volunteers.length }} 人报名，剩余
        {{ roomStore.remainingSeconds }} 秒。
      </p>
      <button :class="roomStore.isVolunteer ? 'secondary' : ''" @click="toggleVolunteer">
        {{ roomStore.isVolunteer ? '取消报名' : '我要当画师' }}
      </button>
    </div>

    <!-- 选词阶段 -->
    <div v-else-if="roomStore.phase === 'WORD_SELECTION'" class="card action-card">
      <template v-if="roomStore.isArtist">
        <h3 class="section-title">请选择一个词语</h3>
        <div class="word-options">
          <button
            v-for="option in roomStore.wordOptions"
            :key="option"
            class="word-option"
            @click="chooseWord(option)"
          >
            {{ option }}
          </button>
        </div>
        <p v-if="roomStore.wordOptions.length === 0" class="muted">正在获取候选词…</p>
        <p class="muted">剩余 {{ roomStore.remainingSeconds }} 秒，超时自动选择第一个词。</p>
      </template>
      <template v-else>
        <h3 class="section-title">画师正在选词</h3>
        <p class="muted">剩余 {{ roomStore.remainingSeconds }} 秒，请稍候…</p>
      </template>
    </div>

    <!-- 结算阶段 -->
    <div v-else-if="roomStore.phase === 'ROUND_RESULT'" class="card result-card">
      <h3 class="section-title">本轮答案：{{ roomStore.roundResult?.word ?? '—' }}</h3>
      <p class="muted">
        画师 {{ roomStore.roundResult?.artistNickname || '—' }} 获得
        {{ roomStore.roundResult?.artistScore ?? 0 }} 分
      </p>
      <ul class="result-list">
        <li v-for="entry in roomStore.roundResult?.entries ?? []" :key="entry.playerId">
          <span>第 {{ entry.rank }} 名 · {{ entry.nickname }}</span>
          <strong>+{{ entry.gained }}</strong>
        </li>
      </ul>
      <p v-if="(roomStore.roundResult?.entries?.length ?? 0) === 0" class="muted">
        本轮无人猜中。
      </p>
    </div>

    <!-- 游戏结束 -->
    <div v-else-if="roomStore.phase === 'GAME_FINISHED'" class="card result-card">
      <h3 class="section-title">最终排名</h3>
      <ol class="ranking-list">
        <li v-for="entry in roomStore.finalRanking" :key="entry.playerId">
          <span>第 {{ entry.rank }} 名 · {{ entry.nickname }}</span>
          <strong>{{ entry.score }} 分</strong>
        </li>
      </ol>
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
        <p class="muted">
          {{
            roomStore.phase === 'DRAWING'
              ? 'Canvas 绘画同步将在 P3 实现，此处为占位画布。'
              : '等待绘画阶段开始…'
          }}
        </p>
      </div>

      <aside class="card side">
        <h3 class="section-title">玩家 ({{ players.length }})</h3>
        <ul class="player-list">
          <li v-for="player in players" :key="player.id">
            <span class="dot" :class="{ artist: player.id === roomStore.artistId }"></span>
            {{ player.nickname }}
            <span v-if="player.id === roomStore.selfId" class="self">（你）</span>
            <span v-if="playerTag(player.id)" class="tag">{{ playerTag(player.id) }}</span>
            <strong class="score">{{ player.score }}</strong>
          </li>
        </ul>

        <template v-if="roomStore.phase === 'DRAWING'">
          <h3 class="section-title">词语提示</h3>
          <p class="word-mask">{{ roomStore.wordMask }}</p>
          <p class="muted">已猜中 {{ roomStore.guessedCount }} 人</p>
          <template v-if="!roomStore.isArtist">
            <h3 class="section-title">猜词</h3>
            <div class="guess-row">
              <input
                v-model="guess"
                type="text"
                maxlength="32"
                placeholder="输入你的答案"
                @keyup.enter="submitGuess"
              />
              <button @click="submitGuess">提交</button>
            </div>
            <p v-if="roomStore.answerFeedback" class="muted">{{ roomStore.answerFeedback }}</p>
          </template>
        </template>
      </aside>
    </div>

    <div v-if="roomStore.phase === 'GAME_FINISHED'" class="actions">
      <button class="secondary" @click="router.push('/lobby')">返回大厅</button>
      <button @click="goToResult">查看完整结算</button>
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
  color: #4f46e5;
  font-weight: 600;
}
.action-card {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  align-items: flex-start;
}
.section-title {
  margin: 0.5rem 0 0.25rem;
  font-size: 1rem;
}
.word-options {
  display: flex;
  gap: 0.75rem;
  flex-wrap: wrap;
}
.word-option {
  padding: 0.75rem 1.25rem;
  font-size: 1rem;
  font-weight: 600;
}
.result-card {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.result-list,
.ranking-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  font-size: 0.9rem;
}
.result-list li,
.ranking-list li {
  display: flex;
  justify-content: space-between;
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
.player-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  font-size: 0.9rem;
}
.player-list li {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}
.dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #9ca3af;
  margin-right: 0.4rem;
  flex: 0 0 auto;
}
.dot.artist {
  background: #f59e0b;
}
.self {
  color: #2563eb;
  font-size: 0.8rem;
}
.tag {
  font-size: 0.7rem;
  background: #eef2ff;
  color: #4338ca;
  border-radius: 6px;
  padding: 0.05rem 0.35rem;
}
.score {
  margin-left: auto;
  color: #111827;
}
.word-mask {
  margin: 0;
  font-size: 1.5rem;
  letter-spacing: 0.25rem;
  color: #111827;
}
.guess-row {
  display: flex;
  gap: 0.5rem;
}
.guess-row input {
  flex: 1;
}
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
}
@media (max-width: 900px) {
  .game-grid {
    grid-template-columns: 1fr;
  }
}
</style>
