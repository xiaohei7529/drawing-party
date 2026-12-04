import { defineStore } from 'pinia';
import { ref } from 'vue';

/** 当前本地玩家信息（昵称等）。 */
export const usePlayerStore = defineStore('player', () => {
  const nickname = ref<string>('');

  function setNickname(value: string): void {
    nickname.value = value.trim();
  }

  return { nickname, setNickname };
});
