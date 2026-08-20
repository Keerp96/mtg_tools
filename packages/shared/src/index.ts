export type CounterKey = 'energy' | 'experience' | 'storm' | 'custom';
export type MatchPhase = 'Main' | 'Combat' | 'End' | 'Untap';

export type Player = {
  id: string;
  name: string;
  seat: number;
  life: number;
  poison: number;
  commanderDamage: Record<string, number>;
  counters: Record<string, number>;
};

export type GameState = {
  id: string;
  gameName: string;
  hostId: string;
  players: Player[];
  turn: number;
  round: number;
  phase: MatchPhase;
  defaultLife: number;
  updatedAt: number;
};

export type ClientMessage =
  | {
      type: 'join';
      payload: {
        clientName?: string;
      };
    }
  | {
      type: 'update';
      payload: {
        playerId: string;
        field: 'life' | 'poison';
        value: number;
      };
    }
  | {
      type: 'counter';
      payload: {
        playerId: string;
        counterKey: string;
        delta: number;
      };
    }
  | {
      type: 'rename';
      payload: {
        playerId: string;
        name: string;
      };
    }
  | {
      type: 'set-player-seat';
      payload: {
        playerId: string;
        seat: number;
      };
    }
  | {
      type: 'add-player';
      payload: {
        name?: string;
      };
    }
  | {
      type: 'remove-player';
      payload: {
        playerId: string;
      };
    }
  | {
      type: 'set-match-name';
      payload: {
        gameName: string;
      };
    }
  | {
      type: 'set-default-life';
      payload: {
        defaultLife: number;
      };
    }
  | {
      type: 'set-turn';
      payload: {
        turn: number;
      };
    }
  | {
      type: 'set-round';
      payload: {
        round: number;
      };
    }
  | {
      type: 'set-phase';
      payload: {
        phase: MatchPhase;
      };
    }
  | {
      type: 'reset-player';
      payload: {
        playerId: string;
      };
    }
  | {
      type: 'reset-match';
      payload: {};
    }
  | {
      type: 'replace-state';
      payload: {
        gameState: GameState;
      };
    }
  | {
      type: 'commander-damage';
      payload: {
        playerId: string;
        opponentId: string;
        delta: number;
      };
    };

export type ServerMessage =
  | {
      type: 'sync';
      payload: { gameState: GameState };
    }
  | {
      type: 'status';
      payload: { message: string; connected: boolean };
    };

export const DEFAULT_HOST_URL = 'ws://localhost:3001';

export const createPlayer = (id: string, name: string, life = 20, seat = 1): Player => ({
  id,
  name,
  seat,
  life,
  poison: 0,
  commanderDamage: {},
  counters: {
    energy: 0,
    experience: 0,
    storm: 0,
    custom: 0
  }
});

export const createInitialGameState = (): GameState => ({
  id: 'demo-game',
  gameName: 'Demo Match',
  hostId: 'host',
  turn: 1,
  round: 1,
  phase: 'Main',
  defaultLife: 20,
  updatedAt: Date.now(),
  players: [
    createPlayer('player-1', 'Player One', 20, 1),
    createPlayer('player-2', 'Player Two', 20, 2),
    createPlayer('player-3', 'Player Three', 20, 3),
    createPlayer('player-4', 'Player Four', 20, 4)
  ]
});

export const getPlayerById = (state: GameState, playerId: string): Player | undefined =>
  state.players.find((player) => player.id === playerId);

export const reindexSeats = (players: Player[]): Player[] =>
  players
    .map((player, index) => ({
      ...player,
      seat: index + 1
    }))
    .sort((left, right) => left.seat - right.seat);

export const addPlayer = (state: GameState, name?: string): GameState => {
  const nextIndex = state.players.length + 1;
  const newPlayer = createPlayer(
    `player-${Date.now()}-${nextIndex}`,
    name?.trim() || `Player ${nextIndex}`,
    state.defaultLife,
    nextIndex
  );

  return {
    ...state,
    updatedAt: Date.now(),
    players: reindexSeats([...state.players, newPlayer])
  };
};

export const removePlayer = (state: GameState, playerId: string): GameState => {
  const remainingPlayers = state.players.filter((player) => player.id !== playerId);

  return {
    ...state,
    updatedAt: Date.now(),
    players: reindexSeats(remainingPlayers.length > 0 ? remainingPlayers : [])
  };
};

export const updatePlayerMetric = (
  state: GameState,
  playerId: string,
  field: 'life' | 'poison',
  value: number
): GameState => ({
  ...state,
  updatedAt: Date.now(),
  players: state.players.map((player) =>
    player.id === playerId
      ? {
          ...player,
          [field]: Math.max(0, value)
        }
      : player
  )
});

export const updateCounter = (
  state: GameState,
  playerId: string,
  counterKey: string,
  delta: number
): GameState => ({
  ...state,
  updatedAt: Date.now(),
  players: state.players.map((player) => {
    if (player.id !== playerId) {
      return player;
    }

    return {
      ...player,
      counters: {
        ...player.counters,
        [counterKey]: Math.max(0, (player.counters[counterKey] ?? 0) + delta)
      }
    };
  })
});

export const setMatchName = (state: GameState, gameName: string): GameState => ({
  ...state,
  updatedAt: Date.now(),
  gameName: gameName.trim() || 'Untitled Match'
});

export const setTurn = (state: GameState, turn: number): GameState => ({
  ...state,
  updatedAt: Date.now(),
  turn: Math.max(0, turn)
});

export const renamePlayer = (state: GameState, playerId: string, name: string): GameState => ({
  ...state,
  updatedAt: Date.now(),
  players: state.players.map((player) =>
    player.id === playerId ? { ...player, name: name.trim() || player.name } : player
  )
});

export const setPlayerSeat = (state: GameState, playerId: string, seat: number): GameState => {
  const nextSeat = Math.max(1, seat);
  const reordered = [...state.players]
    .map((player) =>
      player.id === playerId
        ? {
            ...player,
            seat: nextSeat
          }
        : player
    )
    .sort((left, right) => left.seat - right.seat)
    .map((player, index) => ({
      ...player,
      seat: index + 1
    }));

  return {
    ...state,
    updatedAt: Date.now(),
    players: reordered
  };
};

export const setDefaultLife = (state: GameState, defaultLife: number): GameState => ({
  ...state,
  updatedAt: Date.now(),
  defaultLife: Math.max(1, defaultLife),
  players: state.players.map((player) => ({
    ...player,
    life: player.life === state.defaultLife ? Math.max(1, defaultLife) : player.life
  }))
});

export const setRound = (state: GameState, round: number): GameState => ({
  ...state,
  updatedAt: Date.now(),
  round: Math.max(1, round)
});

export const setPhase = (state: GameState, phase: GameState['phase']): GameState => ({
  ...state,
  updatedAt: Date.now(),
  phase
});

export const resetPlayer = (state: GameState, playerId: string): GameState => ({
  ...state,
  updatedAt: Date.now(),
  players: state.players.map((player) =>
    player.id === playerId
      ? {
          ...player,
          life: state.defaultLife,
          poison: 0,
          commanderDamage: {},
          counters: {
            energy: 0,
            experience: 0,
            storm: 0,
            custom: 0
          }
        }
      : player
  )
});

export const setCommanderDamage = (
  state: GameState,
  playerId: string,
  opponentId: string,
  value: number
): GameState => {
  const player = getPlayerById(state, playerId);
  if (!player) {
    return state;
  }

  const previousValue = player.commanderDamage[opponentId] ?? 0;
  const nextValue = Math.max(0, value);
  const damageDelta = nextValue - previousValue;

  return {
    ...state,
    updatedAt: Date.now(),
    players: state.players.map((entry) => {
      if (entry.id !== playerId) {
        return entry;
      }

      return {
        ...entry,
        life: Math.max(0, entry.life - damageDelta),
        commanderDamage: {
          ...entry.commanderDamage,
          [opponentId]: nextValue
        }
      };
    })
  };
};

export const addCommanderDamage = (
  state: GameState,
  playerId: string,
  opponentId: string,
  delta: number
): GameState => {
  const player = getPlayerById(state, playerId);
  if (!player) {
    return state;
  }

  return setCommanderDamage(
    state,
    playerId,
    opponentId,
    (player.commanderDamage[opponentId] ?? 0) + delta
  );
};

export const resetMatch = (state: GameState): GameState => ({
  ...state,
  updatedAt: Date.now(),
  turn: 1,
  round: 1,
  phase: 'Main',
  players: state.players.map((player) => ({
    ...player,
    life: state.defaultLife,
    poison: 0,
    commanderDamage: {},
    counters: {
      energy: 0,
      experience: 0,
      storm: 0,
      custom: 0
    }
  }))
});

export * from './card-search.js';
export * from './persistence.js';
