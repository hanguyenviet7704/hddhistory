export interface IDataSendMessage {
  room?: string;
  event: string;
  payload: any;
}

export interface IDataJoinRoom {
  room: string;
}

export enum SocketClientEvent {
  JOIN_ROOM = 'joinRoom',
  SEND_MESSAGE = 'sendMessage',
  STREAM_MESSAGE = 'streamMessage',
}

export enum SocketServerEvent {
  JOINED_ROOM = 'joinedRoom',
  JOIN_ROOM_ERROR = 'joinRoomError',
  CHAT_STARTED = 'chat:started',
  CHAT_CHUNK = 'chat:chunk',
  CHAT_ENDED = 'chat:ended',
  OUTPUT_PRACTICE_EVENT = 'output-practice:event',
}
