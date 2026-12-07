import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';
import type { Room } from 'colyseus.js';
import { MessageType } from '@drawing-party/protocol';
import type {
  FinalRankingEntry,
  PlayerSummary,
  RoomSettingsPayload,
  RoundResultPayload,
} from '@drawing-party/protocol';
import { createRoom, joinRoomById, type JoinRoomByIdOptions } from '@/services/colyseus';

/** 房间 store：持有当前 Colyseus 房间连接与同步后的只读视图。 */
export const useRoomStore = defineStore('room', () => {
  const room = shallowRef<Room | null>(null);
  const roomId = ref('');
  const roomCode = ref('');
  const phase = ref('WAITING');
  const roundNumber = ref(0);
  const totalRounds = ref(0);
  const hostId = ref('');
  const hasPassword = ref(false);
  const players = ref<PlayerSummary[]>([]);
  const settings = ref<RoomSettingsPayload | null>(null);
  const errorMessage = ref('');
  const artistId = ref('');
  const volunteers = ref<string[]>([]);
  const phaseEndsAt = ref(0);
  const wordLength = ref(0);
  const guessedCount = ref(0);
  const wordOptions = ref<string[]>([]);
  /** 猜词反馈：区分"猜错"和"猜中"，避免玩家误以为消息丢了。 */
  const answerFeedback = ref('');
  const roundResult = ref<RoundResultPayload | null>(null);
  const finalRanking = ref<FinalRankingEntry[]>([]);
  /**
   * 首次状态补丁是否已到达。
   * Colyseus 的 create()/joinById() 一返回就把 Room 交给我们，但此时拿到的还是
   * 一个空 schema，所有字段都是 undefined，真正的数据要走第一次 patch。
   */
  const isStateSynced = ref(false);
  const now = ref(Date.now());
  let ticker: ReturnType<typeof setInterval> | null = null;

  const selfId = computed(() => room.value?.sessionId ?? '');
  const isHost = computed(() => selfId.value !== '' && selfId.value === hostId.value);
  const selfPlayer = computed(() => players.value.find((player) => player.id === selfId.value));
  const allReady = computed(() => players.value.every((player) => player.ready));
  const canStart = computed(
    () =>
      isHost.value &&
      phase.value === 'WAITING' &&
      players.value.length >= (settings.value?.minPlayers ?? 2) &&
      allReady.value,
  );
  const isArtist = computed(() => selfId.value !== '' && selfId.value === artistId.value);
  const isVolunteer = computed(() => volunteers.value.includes(selfId.value));
  const wordMask = computed(() => '＿'.repeat(Math.max(0, wordLength.value)));
  const remainingSeconds = computed(() => {
    if (phaseEndsAt.value <= 0) {
      return 0;
    }
    return Math.max(0, Math.ceil((phaseEndsAt.value - now.value) / 1000));
  });

  /** 从 Colyseus 同步状态刷新只读视图。 */
  function syncFromState(): void {
    const currentRoom = room.value;
    if (!currentRoom) {
      return;
    }
    // 首次 patch 之前所有字段都是 undefined，这里一律按可选处理。
    const state = currentRoom.state as {
      code?: string;
      phase?: string;
      roundNumber?: number;
      totalRounds?: number;
      hostId?: string;
      hasPassword?: boolean;
      settings?: RoomSettingsPayload;
      players?: Map<string, PlayerSummary>;
      artistId?: string;
      volunteers?: string[];
      phaseEndsAt?: number;
      wordLength?: number;
      guessedCount?: number;
    };

    // 房间号是服务端生成后随首个 patch 一起到达，可作为「状态已同步」的判据。
    if (typeof state.code !== 'string' || state.code.length === 0) {
      return;
    }
    isStateSynced.value = true;

    roomId.value = currentRoom.roomId;
    roomCode.value = state.code;
    phase.value = state.phase ?? 'WAITING';
    roundNumber.value = state.roundNumber ?? 0;
    totalRounds.value = state.totalRounds ?? 0;
    hostId.value = state.hostId ?? '';
    hasPassword.value = state.hasPassword === true;
    players.value = Array.from(state.players?.values() ?? []).map((player) => ({
      id: player.id,
      nickname: player.nickname,
      isHost: player.isHost,
      ready: player.ready,
      online: player.online,
      score: player.score,
    }));
    const syncedSettings = state.settings;
    settings.value = syncedSettings
      ? {
          minPlayers: syncedSettings.minPlayers,
          maxPlayers: syncedSettings.maxPlayers,
          totalRounds: syncedSettings.totalRounds,
          volunteerDurationMs: syncedSettings.volunteerDurationMs,
          wordSelectionDurationMs: syncedSettings.wordSelectionDurationMs,
          drawingDurationMs: syncedSettings.drawingDurationMs,
          roundResultDurationMs: syncedSettings.roundResultDurationMs,
        }
      : null;
    artistId.value = state.artistId ?? '';
    volunteers.value = Array.from(state.volunteers ?? []);
    phaseEndsAt.value = state.phaseEndsAt ?? 0;
    wordLength.value = state.wordLength ?? 0;
    guessedCount.value = state.guessedCount ?? 0;
  }

  /** 绑定状态变更回调，保持视图实时。 */
  function bindRoom(nextRoom: Room): void {
    room.value = nextRoom;
    isStateSynced.value = false;
    errorMessage.value = '';
    answerFeedback.value = '';
    wordOptions.value = [];
    roundResult.value = null;
    finalRanking.value = [];
    syncFromState();
    nextRoom.onStateChange(() => syncFromState());
    nextRoom.onMessage(MessageType.SystemError, (message: { message?: string }) => {
      errorMessage.value = message?.message ?? '未知错误';
    });
    nextRoom.onMessage(MessageType.GameWordOptions, (message: { data?: { options?: string[] } }) => {
      wordOptions.value = message?.data?.options ?? [];
    });
    nextRoom.onMessage(MessageType.AnswerCorrect, (message: { data?: { word?: string } }) => {
      answerFeedback.value = `猜中了！答案：${message?.data?.word ?? ''}`;
    });
    nextRoom.onMessage(MessageType.AnswerWrong, (message: { code?: number; message?: string }) => {
      // code !== 0 表示是服务端拒绝（画师猜词、重复猜中等），此时应展示真实原因，
      // 而不是笼统的"答案不对"，否则玩家会一直误以为自己猜错了词。
      const isRejection = typeof message?.code === 'number' && message.code !== 0;
      answerFeedback.value = isRejection
        ? (message?.message ?? '操作被拒绝')
        : '答案不对，再想想～';
    });
    nextRoom.onMessage(MessageType.ScoreRoundResult, (message: { data?: RoundResultPayload }) => {
      if (message?.data) {
        roundResult.value = message.data;
      }
    });
    nextRoom.onMessage(MessageType.ScoreFinalResult, (message: { data?: { ranking?: FinalRankingEntry[] } }) => {
      finalRanking.value = message?.data?.ranking ?? [];
    });

    if (!ticker) {
      ticker = setInterval(() => {
        now.value = Date.now();
      }, 500);
    }
  }

  async function createNewRoom(nickname: string, password?: string): Promise<Room> {
    const nextRoom = await createRoom({ nickname, password: password || undefined });
    bindRoom(nextRoom);
    return nextRoom;
  }

  async function joinExistingRoom(options: JoinRoomByIdOptions): Promise<Room> {
    const nextRoom = await joinRoomById(options);
    bindRoom(nextRoom);
    return nextRoom;
  }

  function setReady(ready: boolean): void {
    room.value?.send(ready ? MessageType.PlayerReady : MessageType.PlayerUnready, {});
  }

  function startGame(): void {
    room.value?.send(MessageType.GameStart, {});
  }

  function updateSettings(patch: Partial<RoomSettingsPayload>): void {
    room.value?.send(MessageType.RoomSettingsUpdate, patch);
  }

  function volunteer(): void {
    room.value?.send(MessageType.GameVolunteer, {});
  }

  function cancelVolunteer(): void {
    room.value?.send(MessageType.GameVolunteerCancel, {});
  }

  function selectWord(word: string): void {
    room.value?.send(MessageType.GameWordSelect, { word });
    wordOptions.value = [];
  }

  function submitAnswer(answer: string): void {
    answerFeedback.value = '已提交，等待服务端判定…';
    room.value?.send(MessageType.AnswerSubmit, { answer });
  }

  async function leaveRoom(): Promise<void> {
    const currentRoom = room.value;
    room.value = null;
    isStateSynced.value = false;
    roomId.value = '';
    roomCode.value = '';
    phase.value = 'WAITING';
    roundNumber.value = 0;
    totalRounds.value = 0;
    players.value = [];
    settings.value = null;
    errorMessage.value = '';
    answerFeedback.value = '';
    artistId.value = '';
    volunteers.value = [];
    phaseEndsAt.value = 0;
    wordLength.value = 0;
    guessedCount.value = 0;
    wordOptions.value = [];
    roundResult.value = null;
    finalRanking.value = [];
    if (currentRoom) {
      await currentRoom.leave(true);
    }
  }

  return {
    room,
    roomId,
    roomCode,
    phase,
    roundNumber,
    totalRounds,
    hostId,
    hasPassword,
    players,
    settings,
    errorMessage,
    artistId,
    volunteers,
    phaseEndsAt,
    wordLength,
    guessedCount,
    wordOptions,
    answerFeedback,
    roundResult,
    finalRanking,
    isStateSynced,
    selfId,
    isHost,
    selfPlayer,
    allReady,
    canStart,
    isArtist,
    isVolunteer,
    wordMask,
    remainingSeconds,
    bindRoom,
    createNewRoom,
    joinExistingRoom,
    setReady,
    startGame,
    updateSettings,
    volunteer,
    cancelVolunteer,
    selectWord,
    submitAnswer,
    leaveRoom,
  };
});
