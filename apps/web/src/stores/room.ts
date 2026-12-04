import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';
import type { Room } from 'colyseus.js';
import { MessageType } from '@drawing-party/protocol';
import type { PlayerSummary, RoomSettingsPayload } from '@drawing-party/protocol';
import { createRoom, joinRoomById, type JoinRoomByIdOptions } from '@/services/colyseus';

/** 房间 store：持有当前 Colyseus 房间连接与同步后的只读视图。 */
export const useRoomStore = defineStore('room', () => {
  const room = shallowRef<Room | null>(null);
  const roomId = ref('');
  const roomCode = ref('');
  const phase = ref('WAITING');
  const hostId = ref('');
  const hasPassword = ref(false);
  const players = ref<PlayerSummary[]>([]);
  const settings = ref<RoomSettingsPayload | null>(null);
  const errorMessage = ref('');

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

  /** 从 Colyseus 同步状态刷新只读视图。 */
  function syncFromState(): void {
    const currentRoom = room.value;
    if (!currentRoom) {
      return;
    }
    const state = currentRoom.state as {
      code: string;
      phase: string;
      hostId: string;
      hasPassword: boolean;
      settings: RoomSettingsPayload;
      players: Map<string, PlayerSummary>;
    };

    roomId.value = currentRoom.roomId;
    roomCode.value = state.code;
    phase.value = state.phase;
    hostId.value = state.hostId;
    hasPassword.value = state.hasPassword;
    players.value = Array.from(state.players.values()).map((player) => ({
      id: player.id,
      nickname: player.nickname,
      isHost: player.isHost,
      ready: player.ready,
      online: player.online,
      score: player.score,
    }));
    settings.value = {
      minPlayers: state.settings.minPlayers,
      maxPlayers: state.settings.maxPlayers,
      totalRounds: state.settings.totalRounds,
      volunteerDurationMs: state.settings.volunteerDurationMs,
      wordSelectionDurationMs: state.settings.wordSelectionDurationMs,
      drawingDurationMs: state.settings.drawingDurationMs,
      roundResultDurationMs: state.settings.roundResultDurationMs,
    };
  }

  /** 绑定状态变更回调，保持视图实时。 */
  function bindRoom(nextRoom: Room): void {
    room.value = nextRoom;
    errorMessage.value = '';
    syncFromState();
    nextRoom.onStateChange(() => syncFromState());
    nextRoom.onMessage(MessageType.SystemError, (message: { message?: string }) => {
      errorMessage.value = message?.message ?? '未知错误';
    });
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

  async function leaveRoom(): Promise<void> {
    const currentRoom = room.value;
    room.value = null;
    roomId.value = '';
    roomCode.value = '';
    players.value = [];
    settings.value = null;
    errorMessage.value = '';
    if (currentRoom) {
      await currentRoom.leave(true);
    }
  }

  return {
    room,
    roomId,
    roomCode,
    phase,
    hostId,
    hasPassword,
    players,
    settings,
    errorMessage,
    selfId,
    isHost,
    selfPlayer,
    allReady,
    canStart,
    bindRoom,
    createNewRoom,
    joinExistingRoom,
    setReady,
    startGame,
    updateSettings,
    leaveRoom,
  };
});
