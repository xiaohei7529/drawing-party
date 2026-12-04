/**
 * 消息类型常量，按 6 类前缀分组，取自后续开发任务书第三部分。
 */
export const MessageType = {
  // room.*
  RoomCreate: 'room.create',
  RoomJoin: 'room.join',
  RoomLeave: 'room.leave',
  RoomInfo: 'room.info',
  RoomPlayerJoined: 'room.player_joined',
  RoomPlayerLeft: 'room.player_left',
  RoomSettingsUpdate: 'room.settings_update',
  RoomSettingsChanged: 'room.settings_changed',
  RoomHostChanged: 'room.host_changed',

  // player.*
  PlayerReady: 'player.ready',
  PlayerUnready: 'player.unready',
  PlayerStatus: 'player.status',
  PlayerReconnect: 'player.reconnect',
  PlayerKicked: 'player.kicked',

  // game.*
  GameStart: 'game.start',
  GameStarted: 'game.started',
  GamePhaseChanged: 'game.phase_changed',
  GameRoundStarted: 'game.round_started',
  GameTimer: 'game.timer',
  GameRoundFinished: 'game.round_finished',
  GameFinished: 'game.finished',
  GameAbort: 'game.abort',
  GamePaused: 'game.paused',
  GameResumed: 'game.resumed',
  GameVolunteer: 'game.volunteer',
  GameVolunteerCancel: 'game.volunteer_cancel',
  GameVolunteerList: 'game.volunteer_list',
  GameArtistSelected: 'game.artist_selected',
  GameWordOptions: 'game.word_options',
  GameWordSelect: 'game.word_select',
  GameWordSelected: 'game.word_selected',

  // draw.*
  DrawStart: 'draw.start',
  DrawPoints: 'draw.points',
  DrawEnd: 'draw.end',
  DrawBroadcast: 'draw.broadcast',
  DrawUndo: 'draw.undo',
  DrawClear: 'draw.clear',
  DrawSnapshot: 'draw.snapshot',

  // answer.*
  AnswerSubmit: 'answer.submit',
  AnswerCorrect: 'answer.correct',
  AnswerWrong: 'answer.wrong',
  AnswerPlayerGuessed: 'answer.player_guessed',
  AnswerHint: 'answer.hint',

  // score.*
  ScoreUpdated: 'score.updated',
  ScoreRoundResult: 'score.round_result',
  ScoreRanking: 'score.ranking',
  ScoreFinalResult: 'score.final_result',

  // system.*
  SystemNotice: 'system.notice',
  SystemError: 'system.error',
} as const;

export type MessageTypeValue = (typeof MessageType)[keyof typeof MessageType];
