import { WebSocketServer, type RawData, type WebSocket } from 'ws';
import {
  addCommanderDamage,
  addPlayer,
  createInitialGameState,
  removePlayer,
  renamePlayer,
  resetMatch,
  resetPlayer,
  setDefaultLife,
  setMatchName,
  setPhase,
  setPlayerSeat,
  setRound,
  setTurn,
  updateCounter,
  updatePlayerMetric,
  type ClientMessage,
  type GameState,
  type ServerMessage
} from '@mtg-tools/shared';

const port = Number(process.env.PORT ?? 3001);

let gameState: GameState = createInitialGameState();
const clients = new Set<WebSocket>();

const send = (socket: WebSocket, message: ServerMessage) => {
  socket.send(JSON.stringify(message));
};

const broadcast = (message: ServerMessage) => {
  const payload = JSON.stringify(message);

  for (const client of clients) {
    if (client.readyState === client.OPEN) {
      client.send(payload);
    }
  }
};

const handleMessage = (message: ClientMessage) => {
  switch (message.type) {
    case 'update': {
      gameState = updatePlayerMetric(gameState, message.payload.playerId, message.payload.field, message.payload.value);
      break;
    }
    case 'counter': {
      gameState = updateCounter(gameState, message.payload.playerId, message.payload.counterKey, message.payload.delta);
      break;
    }
    case 'rename': {
      gameState = renamePlayer(gameState, message.payload.playerId, message.payload.name);
      break;
    }
    case 'set-player-seat': {
      gameState = setPlayerSeat(gameState, message.payload.playerId, message.payload.seat);
      break;
    }
    case 'add-player': {
      gameState = addPlayer(gameState, message.payload.name);
      break;
    }
    case 'remove-player': {
      gameState = removePlayer(gameState, message.payload.playerId);
      break;
    }
    case 'set-match-name': {
      gameState = setMatchName(gameState, message.payload.gameName);
      break;
    }
    case 'set-default-life': {
      gameState = setDefaultLife(gameState, message.payload.defaultLife);
      break;
    }
    case 'set-turn': {
      gameState = setTurn(gameState, message.payload.turn);
      break;
    }
    case 'set-round': {
      gameState = setRound(gameState, message.payload.round);
      break;
    }
    case 'set-phase': {
      gameState = setPhase(gameState, message.payload.phase);
      break;
    }
    case 'reset-player': {
      gameState = resetPlayer(gameState, message.payload.playerId);
      break;
    }
    case 'reset-match': {
      gameState = resetMatch(gameState);
      break;
    }
    case 'replace-state': {
      gameState = message.payload.gameState;
      break;
    }
    case 'commander-damage': {
      gameState = addCommanderDamage(
        gameState,
        message.payload.playerId,
        message.payload.opponentId,
        message.payload.delta
      );
      break;
    }
    default:
      break;
  }

  broadcast({ type: 'sync', payload: { gameState } });
};

const wss = new WebSocketServer({ port, host: '0.0.0.0' });

wss.on('connection', (socket: WebSocket) => {
  clients.add(socket);
  send(socket, { type: 'sync', payload: { gameState } });
  send(socket, { type: 'status', payload: { connected: true, message: 'Connected to MTG tracker host' } });

  socket.on('message', (raw: RawData) => {
    try {
      const parsed = JSON.parse(raw.toString()) as ClientMessage;
      handleMessage(parsed);
    } catch (error) {
      console.error('Failed to parse socket message', error);
    }
  });

  socket.on('close', () => {
    clients.delete(socket);
  });
});

console.log(`MTG tracker WebSocket host running on ws://localhost:${port}`);
