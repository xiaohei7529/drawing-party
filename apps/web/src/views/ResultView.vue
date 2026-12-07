<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { useRoomStore } from '@/stores/room';

const router = useRouter();
const roomStore = useRoomStore();

/** 排名来自服务端 `score.final_result` 广播，前端不做任何计算。 */
const ranking = computed(() => roomStore.finalRanking);

const podiumLabels = ['冠军', '亚军', '季军'];

/** 离开结算页必须断开房间连接，否则服务端会残留一条僵尸连接（同昵称会显示成两人）。 */
async function backToLobby(): Promise<void> {
  await roomStore.leaveRoom();
  router.push('/lobby');
}

/** 下一局：同样先断开，再回首页重新创建/加入。 */
async function startNextRound(): Promise<void> {
  await roomStore.leaveRoom();
  router.push('/');
}
</script>

<template>
  <section class="result">
    <h2 class="page-title">游戏结算</h2>

    <div class="podium">
      <div
        v-for="item in ranking.slice(0, 3)"
        :key="item.rank"
        :class="['podium-item', `rank-${item.rank}`]"
      >
        <div class="crown">{{ podiumLabels[item.rank - 1] }}</div>
        <div class="podium-name">
          {{ item.nickname }}
          <span v-if="item.playerId === roomStore.selfId" class="self">（你）</span>
        </div>
        <div class="podium-score">{{ item.score }} 分</div>
      </div>
    </div>

    <p v-if="ranking.length === 0" class="card empty">
      暂无结算数据，请从游戏页进入或等待整局结束。
    </p>

    <div class="card">
      <h3 class="section-title">完整排名</h3>
      <table class="rank-table">
        <thead>
          <tr>
            <th>名次</th>
            <th>玩家</th>
            <th>总积分</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in ranking" :key="item.playerId">
            <td>{{ item.rank }}</td>
            <td>{{ item.nickname }}</td>
            <td>{{ item.score }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="actions">
      <button class="secondary" @click="backToLobby">返回大厅</button>
      <button @click="startNextRound">下一局</button>
    </div>
  </section>
</template>

<style scoped>
.result {
  max-width: 720px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.podium {
  display: flex;
  justify-content: center;
  align-items: flex-end;
  gap: 1rem;
  padding: 1rem 0;
}
.podium-item {
  flex: 1;
  max-width: 180px;
  text-align: center;
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  padding: 1rem;
}
.rank-1 {
  border-color: #fbbf24;
  box-shadow: 0 4px 14px rgba(251, 191, 36, 0.25);
}
.crown {
  font-size: 0.85rem;
  color: #92400e;
  font-weight: 700;
}
.rank-1 .crown {
  color: #b45309;
}
.podium-name {
  margin: 0.4rem 0;
  font-weight: 600;
}
.self {
  color: #2563eb;
  font-size: 0.8rem;
}
.empty {
  margin: 0;
  color: #6b7280;
  font-size: 0.9rem;
}
.podium-score {
  color: #2563eb;
  font-weight: 700;
}
.section-title {
  margin: 0 0 0.75rem;
  font-size: 1.05rem;
}
.rank-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9rem;
}
.rank-table th,
.rank-table td {
  text-align: left;
  padding: 0.5rem;
  border-bottom: 1px solid #e5e7eb;
}
.rank-table th {
  color: #6b7280;
  font-weight: 600;
}
.actions {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
}
@media (max-width: 640px) {
  .podium {
    flex-direction: column;
    align-items: stretch;
  }
  .podium-item {
    max-width: none;
  }
  .rank-table {
    font-size: 0.8rem;
  }
}
</style>
