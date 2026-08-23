import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Button } from '@mtg-tools/ui';
import {
  DEFAULT_HOST_URL,
  buildRuleReferences,
  getCardDetails,
  loadMatchHistory,
  loadMatchState,
  saveMatchSnapshot,
  saveMatchState,
  searchCards,
  type CardSearchEntry,
  type ClientMessage,
  type GameState,
  type MatchSnapshot,
  type Player
} from '@mtg-tools/shared';

const metricButtons = [
  { label: '-5', value: -5 },
  { label: '-1', value: -1 },
  { label: '+1', value: 1 },
  { label: '+5', value: 5 }
];

const counterKeys = ['energy', 'experience', 'storm', 'custom'];
const STORAGE_KEY = 'mtg-tracker-last-session';
const DISCOVERY_PREFIXES = ['192.168.0.', '192.168.1.', '10.0.0.', '10.0.1.', '172.16.0.', '172.17.0.', '172.18.0.', '172.19.0.'];
const DISCOVERY_SUFFIXES = ['1', '2', '3', '5', '10', '15', '20', '25', '50', '100', '150', '200'];

const buildDiscoveryCandidates = (): string[] => {
  const seen = new Set<string>();
  const candidates: string[] = [];

  const push = (value: string) => {
    if (!value || seen.has(value)) {
      return;
    }

    seen.add(value);
    candidates.push(value);
  };

  push(DEFAULT_HOST_URL);

  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    if (hostname && hostname !== 'localhost' && hostname !== '127.0.0.1' && hostname !== '0.0.0.0') {
      push(`ws://${hostname}:3001`);
    }
  }

  for (const prefix of DISCOVERY_PREFIXES) {
    for (const suffix of DISCOVERY_SUFFIXES) {
      push(`ws://${prefix}${suffix}:3001`);
    }
  }

  return candidates;
};

const probeSocketHost = (candidate: string): Promise<string | null> => new Promise((resolve) => {
  const socket = new WebSocket(candidate);
  const timeout = window.setTimeout(() => {
    socket.close();
    resolve(null);
  }, 250);

  socket.onopen = () => {
    window.clearTimeout(timeout);
    const hostname = candidate.replace(/^ws:\/\//, '').replace(/:\d+$/, '');
    socket.close();
    resolve(`http://${hostname}:5174`);
  };

  socket.onerror = () => {
    window.clearTimeout(timeout);
    resolve(null);
  };
});

const App = () => {
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [matchNameInput, setMatchNameInput] = useState('');
  const [joinUrl, setJoinUrl] = useState('http://localhost:5174');
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const [cardQuery, setCardQuery] = useState('');
  const [cardResults, setCardResults] = useState<CardSearchEntry[]>([]);
  const [selectedCard, setSelectedCard] = useState<CardSearchEntry | null>(null);
  const [cardStatus, setCardStatus] = useState('');
  const [history, setHistory] = useState<MatchSnapshot[]>([]);
  const [projectorMode, setProjectorMode] = useState(false);
  const [activeTab, setActiveTab] = useState<'main' | 'join' | 'session'>('main');
  const [status, setStatus] = useState('Connecting...');
  const [tileViews, setTileViews] = useState<Record<string, 'front' | 'poison' | 'commander'>>({});
  const [draggingPlayerId, setDraggingPlayerId] = useState<string | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const retryTimerRef = useRef<number | null>(null);

  const connectSocket = () => {
    const socket = new WebSocket(DEFAULT_HOST_URL);
    socketRef.current = socket;

    socket.onopen = () => {
      setStatus('Connected to local host');
      if (retryTimerRef.current) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };

    socket.onmessage = (event) => {
      const message = JSON.parse(event.data) as {
        type?: string;
        payload?: { gameState?: GameState; message?: string; connected?: boolean };
      };

      if (message.type === 'sync' && message.payload?.gameState) {
        setGameState(message.payload.gameState);
      }

      if (message.type === 'status' && message.payload?.message) {
        setStatus(message.payload.message);
      }
    };

    socket.onerror = () => {
      setStatus('Host unreachable — retrying...');
    };

    socket.onclose = () => {
      setStatus('Disconnected from host — reconnecting...');
      if (!retryTimerRef.current) {
        retryTimerRef.current = window.setTimeout(() => {
          connectSocket();
        }, 2000);
      }
    };
  };

  useEffect(() => {
    const discoverJoinUrl = async () => {
      const candidates = buildDiscoveryCandidates();

      for (const candidate of candidates) {
        const discoveredUrl = await probeSocketHost(candidate);
        if (discoveredUrl) {
          setJoinUrl(discoveredUrl);
          return;
        }
      }
    };

    const hydrateHistory = async () => {
      const snapshots = await loadMatchHistory();
      setHistory(snapshots.slice(0, 10));

      const latestSaved = await loadMatchState();
      if (latestSaved) {
        setGameState(latestSaved);
      }
    };

    void discoverJoinUrl();
    void hydrateHistory();
    connectSocket();

    return () => {
      if (retryTimerRef.current) {
        window.clearTimeout(retryTimerRef.current);
      }
      socketRef.current?.close();
    };
  }, []);

  useEffect(() => {
    if (!joinUrl) {
      return;
    }

    QRCode.toDataURL(joinUrl)
      .then((image: string) => setQrCodeUrl(image))
      .catch(() => setQrCodeUrl(''));
  }, [joinUrl]);

  useEffect(() => {
    if (gameState) {
      setMatchNameInput(gameState.gameName);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(gameState));
      }
      void saveMatchState(gameState);
    }
  }, [gameState]);

  useEffect(() => {
    const syncProjectorState = () => {
      setProjectorMode(Boolean(document.fullscreenElement));
    };

    document.addEventListener('fullscreenchange', syncProjectorState);
    return () => document.removeEventListener('fullscreenchange', syncProjectorState);
  }, []);

  const sendMessage = (message: ClientMessage) => {
    const socket = socketRef.current;
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(message));
    }
  };

  const toggleProjectorMode = async () => {
    const nextMode = !projectorMode;
    setProjectorMode(nextMode);

    if (typeof document === 'undefined') {
      return;
    }

    if (nextMode) {
      const element = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void>;
      };

      if (element.requestFullscreen) {
        await element.requestFullscreen();
      } else if (element.webkitRequestFullscreen) {
        await element.webkitRequestFullscreen();
      }
      return;
    }

    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => undefined);
    }
  };

  const reorderPlayers = (draggedPlayerId: string, targetPlayerId: string) => {
    if (!gameState) {
      return;
    }

    const players = [...gameState.players];
    const draggedIndex = players.findIndex((player) => player.id === draggedPlayerId);
    const targetIndex = players.findIndex((player) => player.id === targetPlayerId);

    if (draggedIndex < 0 || targetIndex < 0 || draggedIndex === targetIndex) {
      return;
    }

    const [movedPlayer] = players.splice(draggedIndex, 1);
    players.splice(targetIndex, 0, movedPlayer);

    players.forEach((player, index) => {
      if (player.seat !== index + 1) {
        sendMessage({
          type: 'set-player-seat',
          payload: {
            playerId: player.id,
            seat: index + 1
          }
        });
      }
    });
  };

  const saveSnapshot = async () => {
    if (!gameState) {
      return;
    }

    const snapshot = await saveMatchSnapshot(gameState);
    setHistory((current) => [snapshot, ...current].slice(0, 10));
    setStatus('Match snapshot saved');
  };

  const restoreSnapshot = async (snapshotId: string) => {
    const snapshot = history.find((entry) => entry.id === snapshotId);
    if (!snapshot) {
      return;
    }

    setGameState(snapshot.gameState);
    setStatus('Restored saved snapshot');
    await saveMatchState(snapshot.gameState);
  };

  const handleCardSearch = async (query: string) => {
    const trimmed = query.trim();
    setCardQuery(trimmed);

    if (!trimmed) {
      setCardResults([]);
      setSelectedCard(null);
      setCardStatus('');
      return;
    }

    setCardStatus('Searching Scryfall...');
    const results = await searchCards(trimmed);
    setCardResults(results);

    if (results.length === 0) {
      setSelectedCard(null);
      setCardStatus('No card matches found');
      return;
    }

    const firstMatch = results[0];
    const details = await getCardDetails(firstMatch.name);
    setSelectedCard(details ?? firstMatch);
    setCardStatus('Showing top match');
  };

  const adjustPlayerMetric = (playerId: string, field: 'life' | 'poison', delta: number) => {
    const currentPlayer = gameState?.players.find((player) => player.id === playerId);
    if (!currentPlayer) {
      return;
    }

    const nextValue = Math.max(0, (currentPlayer[field] ?? 0) + delta);
    sendMessage({
      type: 'update',
      payload: {
        playerId,
        field,
        value: nextValue
      }
    });
  };

  const adjustCounter = (playerId: string, counterKey: string, delta: number) => {
    sendMessage({
      type: 'counter',
      payload: {
        playerId,
        counterKey,
        delta
      }
    });
  };

  const adjustCommanderDamage = (playerId: string, opponentId: string, delta: number) => {
    sendMessage({
      type: 'commander-damage',
      payload: {
        playerId,
        opponentId,
        delta
      }
    });
  };

  const addPlayer = () => {
    const nextNumber = (gameState?.players.length ?? 0) + 1;
    sendMessage({
      type: 'add-player',
      payload: {
        name: `Player ${nextNumber}`
      }
    });
  };

  const removePlayer = (playerId: string) => {
    if (!gameState || gameState.players.length <= 1) {
      return;
    }

    sendMessage({
      type: 'remove-player',
      payload: {
        playerId
      }
    });
  };

  const resetMatch = () => {
    if (typeof window !== 'undefined' && !window.confirm('Reset the current match?')) {
      return;
    }

    sendMessage({
      type: 'reset-match',
      payload: {}
    });
  };

  const resetPlayerState = (playerId: string) => {
    if (typeof window !== 'undefined' && !window.confirm('Reset this player to the default life total and clear counters?')) {
      return;
    }

    sendMessage({
      type: 'reset-player',
      payload: {
        playerId
      }
    });
  };

  const updateMatchName = () => {
    if (!matchNameInput) {
      return;
    }

    sendMessage({
      type: 'set-match-name',
      payload: {
        gameName: matchNameInput
      }
    });
  };

  const setTurn = (delta: number) => {
    if (!gameState) {
      return;
    }

    sendMessage({
      type: 'set-turn',
      payload: {
        turn: Math.max(0, gameState.turn + delta)
      }
    });
  };

  const setRoundValue = (delta: number) => {
    if (!gameState) {
      return;
    }

    sendMessage({
      type: 'set-round',
      payload: {
        round: Math.max(1, gameState.round + delta)
      }
    });
  };

  const setPhaseValue = (phase: 'Main' | 'Combat' | 'End' | 'Untap') => {
    sendMessage({
      type: 'set-phase',
      payload: {
        phase
      }
    });
  };

  const setDefaultLifeValue = (value: number) => {
    sendMessage({
      type: 'set-default-life',
      payload: {
        defaultLife: value
      }
    });
  };

  const setPlayerTileView = (playerId: string, nextView: 'front' | 'poison' | 'commander') => {
    setTileViews((current) => ({
      ...current,
      [playerId]: nextView
    }));
  };

  const renderPlayerTile = (player: Player) => {
    const currentView = tileViews[player.id] ?? 'front';
    const opponents = gameState?.players.filter((candidate) => candidate.id !== player.id) ?? [];
    const totalCommanderDamage = Object.values(player.commanderDamage).reduce((sum, value) => sum + value, 0);

    if (currentView === 'poison') {
      return (
        <section
          key={player.id}
          className="relative flex h-full w-full min-h-[360px] min-w-0 flex-col self-stretch overflow-hidden rounded-[2rem] border border-orange-400/80 bg-slate-900/80 p-4 shadow-[0_0_0_2px_rgba(251,146,60,0.35)]"
        >
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setPlayerTileView(player.id, 'front')}
              className="rounded-full border border-slate-600 bg-slate-800 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-200"
            >
              Back
            </button>
            <span className="text-[10px] uppercase tracking-[0.25em] text-slate-300">Poison & counters</span>
          </div>
          <div className="mb-3 text-4xl font-black text-emerald-300">{player.poison}</div>
          <div className="grid flex-1 grid-cols-2 gap-2">
            {counterKeys.map((counterKey) => (
              <div key={`${player.id}-${counterKey}`} className="rounded-2xl border border-slate-700 bg-slate-800 p-2">
                <div className="mb-2 flex items-center justify-between text-[10px] uppercase tracking-[0.2em] text-slate-400">
                  <span>{counterKey}</span>
                  <span>{player.counters[counterKey] ?? 0}</span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => adjustCounter(player.id, counterKey, -1)}
                    className="flex-1 rounded-xl bg-slate-700 px-2 py-2 text-sm font-bold text-white"
                  >
                    -
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustCounter(player.id, counterKey, 1)}
                    className="flex-1 rounded-xl bg-slate-700 px-2 py-2 text-sm font-bold text-white"
                  >
                    +
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => adjustPlayerMetric(player.id, 'poison', -1)}
              className="flex-1 rounded-xl border border-slate-600 bg-slate-800 px-3 py-2 text-sm font-semibold text-white"
            >
              -1 poison
            </button>
            <button
              type="button"
              onClick={() => adjustPlayerMetric(player.id, 'poison', 1)}
              className="flex-1 rounded-xl border border-emerald-500/50 bg-emerald-500/15 px-3 py-2 text-sm font-semibold text-emerald-100"
            >
              +1 poison
            </button>
          </div>
        </section>
      );
    }

    if (currentView === 'commander') {
      return (
        <section
          key={player.id}
          className="relative flex h-full w-full min-h-[360px] min-w-0 flex-col self-stretch overflow-hidden rounded-[2rem] border border-orange-400/80 bg-slate-900/80 p-4 shadow-[0_0_0_2px_rgba(251,146,60,0.35)]"
        >
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setPlayerTileView(player.id, 'front')}
              className="rounded-full border border-slate-600 bg-slate-800 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-200"
            >
              Back
            </button>
            <span className="text-[10px] uppercase tracking-[0.25em] text-rose-200">Commander damage</span>
          </div>
          <div className="mb-4 text-3xl font-black text-rose-200">Total {totalCommanderDamage}</div>
          <div className="space-y-2">
            {opponents.length === 0 ? (
              <p className="text-sm text-slate-400">No opponents in the match.</p>
            ) : (
              opponents.map((opponent) => (
                <div key={`${player.id}-${opponent.id}`} className="rounded-2xl border border-slate-700 bg-slate-800 p-3">
                  <div className="mb-2 flex items-center justify-between text-sm text-slate-200">
                    <span>{opponent.name}</span>
                    <span className="font-bold text-rose-200">{player.commanderDamage[opponent.id] ?? 0}</span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => adjustCommanderDamage(player.id, opponent.id, -1)}
                      className="flex-1 rounded-xl border border-slate-600 bg-slate-700 px-2 py-2 text-sm font-semibold text-white"
                    >
                      -1
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustCommanderDamage(player.id, opponent.id, 1)}
                      className="flex-1 rounded-xl border border-rose-500/50 bg-rose-500/15 px-2 py-2 text-sm font-semibold text-rose-100"
                    >
                      +1
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      );
    }

    return (
      <section
        key={player.id}
        draggable
        onDragStart={() => setDraggingPlayerId(player.id)}
        onDragOver={(event) => event.preventDefault()}
        onDrop={() => {
          if (draggingPlayerId && draggingPlayerId !== player.id) {
            reorderPlayers(draggingPlayerId, player.id);
          }
          setDraggingPlayerId(null);
        }}
        className="group relative flex h-full w-full min-h-[360px] min-w-0 flex-col self-stretch overflow-hidden rounded-[2rem] border border-orange-400/80 bg-[linear-gradient(135deg,rgba(45,40,35,0.92),rgba(71,65,56,0.96),rgba(41,52,56,0.94))] p-4 shadow-[0_0_0_2px_rgba(251,146,60,0.35)]"
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(255,255,255,0.12),transparent_40%)]" />
        <div className="relative flex h-full flex-col">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = 'move';
                  setDraggingPlayerId(player.id);
                }}
                onDragEnd={() => setDraggingPlayerId(null)}
                className="rounded-full border border-slate-200/70 bg-white/10 px-2 py-1 text-xs font-bold text-slate-100"
              >
                ⋮⋮
              </button>
              <div>
                <div className="text-[10px] uppercase tracking-[0.24em] text-orange-100/80">Player {player.seat}</div>
                <div className="mt-1 text-2xl font-black text-slate-50">{player.name}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPlayerTileView(player.id, 'poison')}
              className="rounded-full border border-white/80 bg-white/10 px-3 py-2 text-lg font-black text-emerald-200 shadow-inner shadow-slate-950/40"
            >
              {player.poison}
            </button>
          </div>

          <div className="relative flex flex-1 items-center justify-center">
            <button
              type="button"
              onClick={() => adjustPlayerMetric(player.id, 'life', 1)}
              className="absolute inset-x-0 top-0 h-1/2 rounded-t-[2rem] bg-transparent"
              aria-label={`Increase life for ${player.name}`}
            />
            <button
              type="button"
              onClick={() => adjustPlayerMetric(player.id, 'life', -1)}
              className="absolute inset-x-0 bottom-0 h-1/2 rounded-b-[2rem] bg-transparent"
              aria-label={`Decrease life for ${player.name}`}
            />
            <div className="relative z-10 text-[7rem] font-black leading-none tracking-[-0.08em] text-slate-100">
              {player.life}
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setPlayerTileView(player.id, 'commander')}
              className="rounded-full border border-rose-300/60 bg-rose-500/10 px-3 py-2 text-[10px] uppercase tracking-[0.2em] text-rose-100"
            >
              {totalCommanderDamage} dmg
            </button>
            <button
              type="button"
              onClick={() => resetPlayerState(player.id)}
              className="rounded-full border border-slate-300/60 bg-white/10 px-3 py-2 text-[10px] uppercase tracking-[0.2em] text-slate-100"
            >
              Reset
            </button>
          </div>
        </div>
      </section>
    );
  };

  const saveSession = () => {
    if (!gameState) {
      return;
    }

    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(gameState));
      setStatus('Session saved locally');
    }
  };

  const loadSession = () => {
    if (typeof window === 'undefined') {
      return;
    }

    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      setStatus('No saved session found');
      return;
    }

    try {
      const parsed = JSON.parse(raw) as GameState;
      sendMessage({
        type: 'replace-state',
        payload: {
          gameState: parsed
        }
      });
      setStatus('Loaded saved session');
    } catch {
      setStatus('Saved session is invalid');
    }
  };

  if (projectorMode && gameState) {
    return (
      <div className="min-h-screen bg-black text-white">
        <div className="relative min-h-screen bg-[radial-gradient(circle_at_top,_rgba(14,165,233,0.15),_transparent_45%),linear-gradient(135deg,#020617,#111827_35%,#020617)] px-6 py-5">
          <div className="mb-4 flex items-center justify-between gap-4 border-b border-slate-700 pb-4">
            <div>
              <p className="text-xs uppercase tracking-[0.35em] text-cyan-300">Projector view</p>
              <h1 className="mt-2 text-4xl font-black text-white">{gameState.gameName}</h1>
            </div>
            <div className="flex items-center gap-3">
              <div className="rounded-full border border-amber-400/40 bg-amber-500/10 px-4 py-2 text-sm text-amber-200">
                T {gameState.turn} · R {gameState.round} · {gameState.phase}
              </div>
              <button
                type="button"
                onClick={() => void toggleProjectorMode()}
                className="rounded-full border border-slate-600 bg-slate-900/90 px-4 py-2 text-sm font-medium text-white transition hover:border-cyan-400 hover:text-cyan-200"
              >
                Exit view
              </button>
            </div>
          </div>

          <div
            className="grid h-[calc(100vh-9rem)] w-full auto-rows-fr grid-cols-1 items-stretch gap-4"
            style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 18rem), 1fr))' }}
          >
            {gameState.players.map((player) => (
              <section
                key={player.id}
                className="group relative flex h-full w-full min-h-[220px] min-w-0 flex-col self-stretch overflow-hidden rounded-[2rem] border border-orange-400/80 bg-[linear-gradient(150deg,rgba(45,40,35,0.9),rgba(67,76,76,0.94),rgba(30,42,48,0.97))] p-4 shadow-[0_0_0_2px_rgba(251,146,60,0.35)]"
              >
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(255,255,255,0.14),transparent_38%)]" />
                <div className="relative flex h-full flex-col">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.25em] text-orange-100/80">Player {player.seat}</p>
                      <h2 className="mt-2 text-3xl font-black text-white">{player.name}</h2>
                    </div>
                    <button
                      type="button"
                      className="rounded-full border border-white/70 bg-white/10 px-3 py-2 text-lg font-black text-emerald-200"
                    >
                      {player.poison}
                    </button>
                  </div>

                  <div className="relative flex flex-1 items-center justify-center">
                    <div className="text-[9rem] font-black leading-none tracking-[-0.08em] text-slate-100">{player.life}</div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-3">
                    <div className="rounded-full border border-rose-400/60 bg-rose-500/10 px-3 py-2 text-xs uppercase tracking-[0.2em] text-rose-100">
                      {Object.values(player.commanderDamage).reduce((sum, value) => sum + value, 0)} dmg
                    </div>
                    <div className="text-sm text-slate-200">Turn {gameState.turn}</div>
                  </div>
                </div>
              </section>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 px-6 py-5 text-white">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-700 pb-4">
        <div>
          <p className="text-sm uppercase tracking-[0.25em] text-cyan-300">Host display</p>
          <h1 className="mt-2 text-4xl font-black">MTG Tracker</h1>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <div className="flex items-center gap-2 rounded-full border border-slate-700 bg-slate-900 p-1">
            {(['main', 'join', 'session'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`rounded-full px-3 py-2 text-xs font-semibold uppercase tracking-[0.2em] transition ${activeTab === tab ? 'bg-cyan-500/20 text-cyan-100' : 'text-slate-300 hover:text-white'}`}
              >
                {tab === 'main' ? 'Main' : tab === 'join' ? 'Join' : 'Session'}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void toggleProjectorMode()}
            className="rounded-full border border-cyan-500/40 bg-cyan-500/10 px-4 py-2 text-sm font-medium text-cyan-100 transition hover:border-cyan-300 hover:bg-cyan-500/20"
          >
            {projectorMode ? 'Exit TV mode' : 'TV mode'}
          </button>
          {gameState && (
            <>
              <label className="flex items-center gap-2 rounded-full border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200">
                <span>Phase</span>
                <select
                  value={gameState.phase}
                  className="rounded border border-slate-700 bg-slate-800 px-2 py-1 text-white"
                  onChange={(event) => setPhaseValue(event.target.value as 'Main' | 'Combat' | 'End' | 'Untap')}
                >
                  <option value="Main">Main</option>
                  <option value="Combat">Combat</option>
                  <option value="End">End</option>
                  <option value="Untap">Untap</option>
                </select>
              </label>
              <div className="flex items-center gap-2 rounded-full border border-slate-700 bg-slate-900 px-2 py-1.5">
                <span className="text-sm text-slate-300">Turn</span>
                <Button variant="secondary" onClick={() => setTurn(-1)}>-</Button>
                <span className="min-w-[32px] text-center text-lg font-bold">{gameState.turn}</span>
                <Button onClick={() => setTurn(1)}>+</Button>
              </div>
              <div className="flex items-center gap-2 rounded-full border border-slate-700 bg-slate-900 px-2 py-1.5">
                <span className="text-sm text-slate-300">Round</span>
                <Button variant="secondary" onClick={() => setRoundValue(-1)}>-</Button>
                <span className="min-w-[32px] text-center text-lg font-bold">{gameState.round}</span>
                <Button onClick={() => setRoundValue(1)}>+</Button>
              </div>
            </>
          )}
          <div className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-200">
            {status}
          </div>
        </div>
      </header>

      {activeTab === 'join' && (
        <div className="mb-6 grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-2xl border border-slate-700 bg-slate-900 p-4">
            <p className="text-xs uppercase tracking-[0.22em] text-cyan-300">Mobile join</p>
            <div className="mt-3 flex items-center gap-3">
              <input
                value={joinUrl}
                readOnly
                className="flex-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-white"
              />
              <Button variant="secondary" onClick={() => void (async () => {
                const candidates = buildDiscoveryCandidates();
                for (const candidate of candidates) {
                  const discovered = await probeSocketHost(candidate);
                  if (discovered) {
                    setJoinUrl(discovered);
                    break;
                  }
                }
              })()}>Refresh</Button>
            </div>
            <p className="mt-3 text-sm text-slate-300">
              Scan this QR code on a device on the same local network, then open the mobile app or browser and connect to the host.
            </p>
          </div>

          <div className="flex items-center justify-center rounded-2xl border border-slate-700 bg-slate-900 p-4">
            {qrCodeUrl ? (
              <img src={qrCodeUrl} alt="QR code for joining the mobile app" className="h-48 w-48 rounded-xl bg-white p-2" />
            ) : (
              <div className="flex h-48 w-48 items-center justify-center rounded-xl border border-dashed border-slate-600 text-sm text-slate-400">
                QR unavailable
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'session' && (
        <div className="mb-6 rounded-2xl border border-slate-700 bg-slate-900 p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="text-xs uppercase tracking-[0.22em] text-cyan-300">Session vault</p>
            <span className="text-[10px] text-slate-400">{history.length} saved snapshots</span>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => void saveSnapshot()}>Save snapshot</Button>
            <Button variant="secondary" onClick={saveSession}>Save session</Button>
            <Button variant="secondary" onClick={loadSession}>Load session</Button>
          </div>
          {history.length > 0 && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
              {history.slice(0, 5).map((snapshot) => (
                <button
                  key={snapshot.id}
                  type="button"
                  className="rounded-xl border border-slate-600 bg-slate-800 px-3 py-2 text-left text-xs text-slate-200 hover:border-cyan-400"
                  onClick={() => void restoreSnapshot(snapshot.id)}
                >
                  {new Date(snapshot.savedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'session' && gameState && (
        <div className="mb-6 rounded-2xl border border-slate-700 bg-slate-900 p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="text-xs uppercase tracking-[0.22em] text-cyan-300">Match management</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <input
              className="flex-1 min-w-[180px] rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-lg text-white"
              value={matchNameInput}
              onChange={(event) => setMatchNameInput(event.target.value)}
              onBlur={updateMatchName}
              placeholder="Match name"
            />
            <label className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-200">
              <span>Default life</span>
              <input
                type="number"
                min={1}
                value={gameState.defaultLife}
                className="w-16 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-white"
                onChange={(event) => setDefaultLifeValue(Number(event.target.value) || 1)}
              />
            </label>
            <Button onClick={addPlayer}>Add player</Button>
            <Button variant="secondary" onClick={() => {
              const lastPlayer = gameState?.players[gameState.players.length - 1];
              if (lastPlayer) {
                removePlayer(lastPlayer.id);
              }
            }}>Remove last player</Button>
            <Button variant="secondary" onClick={saveSession}>Save</Button>
            <Button variant="secondary" onClick={loadSession}>Load</Button>
            <Button variant="secondary" onClick={resetMatch}>Reset match</Button>
          </div>
        </div>
      )}

      {activeTab === 'main' && (
        gameState ? (
          <>
            <div className="mb-6 rounded-2xl border border-slate-700 bg-slate-900 p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
              <p className="text-xs uppercase tracking-[0.22em] text-cyan-300">Card search</p>
              <span className="text-xs text-slate-400">{cardStatus || 'Ready'}</span>
            </div>
            <div className="flex gap-2">
              <input
                className="flex-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-white"
                placeholder="Search for a card name"
                value={cardQuery}
                onChange={(event) => setCardQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    void handleCardSearch(cardQuery);
                  }
                }}
              />
              <Button onClick={() => void handleCardSearch(cardQuery)}>Search</Button>
            </div>

            {cardResults.length > 0 && (
              <div className="mt-4 grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
                <div className="rounded-2xl border border-slate-700 bg-slate-800 p-3">
                  <p className="mb-2 text-xs uppercase tracking-[0.22em] text-slate-400">Matches</p>
                  <div className="space-y-2">
                    {cardResults.map((card) => (
                      <button
                        key={card.id}
                        type="button"
                        className={`block w-full rounded-xl border px-3 py-2 text-left transition ${selectedCard?.id === card.id ? 'border-cyan-500 bg-cyan-500/10 text-cyan-100' : 'border-slate-600 bg-slate-700 text-slate-100'}`}
                        onClick={async () => {
                          const details = await getCardDetails(card.name);
                          setSelectedCard(details ?? card);
                        }}
                      >
                        <div className="font-semibold">{card.name}</div>
                        <div className="text-xs text-slate-400">{card.type_line || 'Unknown type'}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-700 bg-slate-800 p-3">
                  {selectedCard ? (
                    <>
                      <div className="flex gap-4">
                        {selectedCard.image_uris?.normal && (
                          <img
                            src={selectedCard.image_uris.normal}
                            alt={selectedCard.name}
                            className="h-40 w-28 rounded-xl border border-slate-600 bg-slate-900 object-cover"
                          />
                        )}
                        <div className="flex-1">
                          <div className="text-xl font-bold text-white">{selectedCard.name}</div>
                          <div className="mt-1 text-xs uppercase tracking-[0.18em] text-slate-400">
                            {selectedCard.set_name || 'Unknown set'} / {selectedCard.rarity || 'unknown rarity'}
                          </div>
                          <div className="mt-2 text-sm text-cyan-200">{selectedCard.mana_cost || ''}</div>
                          <div className="mt-2 text-sm text-slate-200">{selectedCard.type_line || 'Unknown type line'}</div>
                        </div>
                      </div>

                      <div className="mt-4 rounded-xl bg-slate-900 p-3 text-sm text-slate-200">
                        <p className="mb-2 text-xs uppercase tracking-[0.20em] text-slate-400">Oracle text</p>
                        <p>{selectedCard.oracle_text || 'No oracle text available for this card.'}</p>
                      </div>

                      <div className="mt-4 rounded-xl bg-slate-900 p-3 text-sm text-slate-200">
                        <p className="mb-2 text-xs uppercase tracking-[0.20em] text-slate-400">Relevant rules</p>
                        <ul className="space-y-2">
                          {buildRuleReferences(selectedCard).map((reference) => (
                            <li key={reference.title} className="rounded-lg bg-slate-800 p-2">
                              <div className="font-semibold text-cyan-200">{reference.title}</div>
                              <div className="mt-1 text-slate-200">{reference.summary}</div>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {selectedCard.rulings && selectedCard.rulings.length > 0 && (
                        <div className="mt-4 rounded-xl bg-slate-900 p-3 text-sm text-slate-200">
                          <p className="mb-2 text-xs uppercase tracking-[0.20em] text-slate-400">Rulings</p>
                          <ul className="space-y-2">
                            {selectedCard.rulings.map((ruling, index) => (
                              <li key={`${selectedCard.id}-ruling-${index}`} className="rounded-lg bg-slate-800 p-2 text-sm text-slate-100">
                                {ruling.comment}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="flex h-full min-h-40 items-center justify-center text-sm text-slate-400">
                      Search for a card to view oracle text and rulings.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div
            className="grid h-[calc(100vh-18rem)] min-h-[420px] w-full auto-rows-fr grid-cols-1 items-stretch gap-5"
            style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 18rem), 1fr))' }}
          >
            {gameState.players.map((player) => renderPlayerTile(player))}
          </div>
         </>
       ) : (
         <div className="rounded-3xl border border-slate-700 bg-slate-900 p-12 text-center text-xl text-slate-300">
           Waiting for tray data...
         </div>
       )
      )}
    </div>
  );
};

export default App;
