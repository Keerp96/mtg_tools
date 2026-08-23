import { useEffect, useMemo, useRef, useState } from 'react';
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

const counterKeys = ['energy', 'experience', 'storm', 'custom'];
const STORAGE_KEY = 'mtg-tracker-last-session';
const DISCOVERY_PREFIXES = ['192.168.0.', '192.168.1.', '10.0.0.', '10.0.1.', '172.16.0.', '172.17.0.', '172.18.0.', '172.19.0.'];
const DISCOVERY_SUFFIXES = ['1', '2', '3', '5', '10', '15', '20', '25', '50', '100', '150', '200'];

const buildDiscoveryCandidates = (currentHost = DEFAULT_HOST_URL): string[] => {
  const seen = new Set<string>();
  const candidates: string[] = [];

  const push = (value: string) => {
    if (!value || seen.has(value)) {
      return;
    }

    seen.add(value);
    candidates.push(value);
  };

  push(currentHost);

  if (typeof window !== 'undefined') {
    const localHostname = window.location.hostname;
    if (localHostname && localHostname !== 'localhost' && localHostname !== '127.0.0.1' && localHostname !== '0.0.0.0') {
      push(`ws://${localHostname}:3001`);
    }
  }

  for (const prefix of DISCOVERY_PREFIXES) {
    for (const suffix of DISCOVERY_SUFFIXES) {
      push(`ws://${prefix}${suffix}:3001`);
    }
  }

  return candidates;
};

const probeHost = (candidate: string): Promise<boolean> => new Promise((resolve) => {
  const socket = new WebSocket(candidate);
  const timeout = window.setTimeout(() => {
    socket.close();
    resolve(false);
  }, 300);

  socket.onopen = () => {
    window.clearTimeout(timeout);
    socket.close();
    resolve(true);
  };

  socket.onerror = () => {
    window.clearTimeout(timeout);
    resolve(false);
  };

  socket.onclose = () => {
    if (socket.readyState === WebSocket.CLOSING || socket.readyState === WebSocket.CLOSED) {
      // no-op: the result has already been determined by open/error callbacks.
    }
  };
});

const App = () => {
  const [hostUrl, setHostUrl] = useState(DEFAULT_HOST_URL);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('');
  const [discoveredHosts, setDiscoveredHosts] = useState<string[]>([]);
  const [cardQuery, setCardQuery] = useState('');
  const [cardResults, setCardResults] = useState<CardSearchEntry[]>([]);
  const [selectedCard, setSelectedCard] = useState<CardSearchEntry | null>(null);
  const [cardStatus, setCardStatus] = useState('');
  const [history, setHistory] = useState<MatchSnapshot[]>([]);
  const [status, setStatus] = useState('Not connected');
  const [tileViews, setTileViews] = useState<Record<string, 'front' | 'poison' | 'commander'>>({});
  const [draggingPlayerId, setDraggingPlayerId] = useState<string | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const retryTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!gameState || !selectedPlayerId) {
      const firstPlayer = gameState?.players[0]?.id;
      if (firstPlayer) {
        setSelectedPlayerId(firstPlayer);
      }
    }
  }, [gameState, selectedPlayerId]);

  const selectedPlayer = useMemo(
    () => gameState?.players.find((player) => player.id === selectedPlayerId) ?? gameState?.players[0] ?? null,
    [gameState, selectedPlayerId]
  );

  useEffect(() => {
    const hydrateHistory = async () => {
      const snapshots = await loadMatchHistory();
      setHistory(snapshots.slice(0, 10));

      const latestSaved = await loadMatchState();
      if (latestSaved) {
        setGameState(latestSaved);
      }
    };

    void hydrateHistory();
  }, []);

  useEffect(() => {
    if (gameState && typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(gameState));
      void saveMatchState(gameState);
    }
  }, [gameState]);

  const discoverHosts = async () => {
    const candidates = buildDiscoveryCandidates(hostUrl);
    setStatus('Scanning local network for the MTG tracker host...');

    const results = [] as string[];
    for (const candidate of candidates) {
      const isLive = await probeHost(candidate);
      if (isLive) {
        results.push(candidate);
      }
    }

    setDiscoveredHosts(results);

    if (results.length > 0) {
      setHostUrl(results[0]);
      setStatus(`Found host on ${results[0]}`);
      return;
    }

    setStatus('No local host discovered yet — use the host URL manually');
  };

  useEffect(() => {
    void discoverHosts();
  }, []);

  const connect = () => {
    if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
      socketRef.current.close();
    }

    const socket = new WebSocket(hostUrl);
    socketRef.current = socket;

    socket.onopen = () => {
      setStatus('Connected');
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
      setStatus('Connection failed — retrying...');
    };

    socket.onclose = () => {
      setStatus('Disconnected — retrying...');
      if (!retryTimerRef.current) {
        retryTimerRef.current = window.setTimeout(() => {
          connect();
        }, 2500);
      }
    };
  };

  const sendMessage = (message: ClientMessage) => {
    const socket = socketRef.current;
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(message));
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
    setStatus('Snapshot saved');
  };

  const restoreSnapshot = async (snapshotId: string) => {
    const snapshot = history.find((entry) => entry.id === snapshotId);
    if (!snapshot) {
      return;
    }

    setGameState(snapshot.gameState);
    setStatus('Snapshot restored');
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

    setCardStatus('Searching...');
    const results = await searchCards(trimmed);
    setCardResults(results);

    if (results.length === 0) {
      setSelectedCard(null);
      setCardStatus('No matches found');
      return;
    }

    const firstMatch = results[0];
    const details = await getCardDetails(firstMatch.name);
    setSelectedCard(details ?? firstMatch);
    setCardStatus('Top match loaded');
  };

  const adjustPlayerMetric = (field: 'life' | 'poison', delta: number) => {
    if (!selectedPlayer) {
      return;
    }

    const nextValue = Math.max(0, (selectedPlayer[field] ?? 0) + delta);
    sendMessage({
      type: 'update',
      payload: {
        playerId: selectedPlayer.id,
        field,
        value: nextValue
      }
    });
  };

  const adjustPlayerMetricForPlayer = (playerId: string, field: 'life' | 'poison', delta: number) => {
    const player = gameState?.players.find((entry) => entry.id === playerId);
    if (!player) {
      return;
    }

    const nextValue = Math.max(0, (player[field] ?? 0) + delta);
    sendMessage({
      type: 'update',
      payload: {
        playerId,
        field,
        value: nextValue
      }
    });
  };

  const adjustCounter = (counterKey: string, delta: number) => {
    if (!selectedPlayer) {
      return;
    }

    sendMessage({
      type: 'counter',
      payload: {
        playerId: selectedPlayer.id,
        counterKey,
        delta
      }
    });
  };

  const adjustCounterForPlayer = (playerId: string, counterKey: string, delta: number) => {
    sendMessage({
      type: 'counter',
      payload: {
        playerId,
        counterKey,
        delta
      }
    });
  };

  const adjustCommanderDamage = (opponentId: string, delta: number) => {
    if (!selectedPlayer) {
      return;
    }

    sendMessage({
      type: 'commander-damage',
      payload: {
        playerId: selectedPlayer.id,
        opponentId,
        delta
      }
    });
  };

  const adjustCommanderDamageForPlayer = (playerId: string, opponentId: string, delta: number) => {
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

  const renameSelectedPlayer = (name: string) => {
    if (!selectedPlayer || !name.trim()) {
      return;
    }

    sendMessage({
      type: 'rename',
      payload: {
        playerId: selectedPlayer.id,
        name: name.trim()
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
    if (typeof window !== 'undefined' && !window.confirm('Reset this player to the default life total?')) {
      return;
    }

    sendMessage({
      type: 'reset-player',
      payload: {
        playerId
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

  const saveSession = () => {
    if (!gameState || typeof window === 'undefined') {
      return;
    }

    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(gameState));
    void saveMatchState(gameState);
    setStatus('Session saved locally');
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
        <div key={player.id} className="mb-4 rounded-[2rem] border border-orange-400/80 bg-slate-900 p-4 shadow-[0_0_0_2px_rgba(251,146,60,0.35)]">
          <div className="mb-3 flex items-center justify-between">
            <button type="button" onClick={() => setPlayerTileView(player.id, 'front')} className="rounded-full border border-slate-600 bg-slate-800 px-2 py-1 text-[10px] uppercase tracking-[0.2em] text-slate-200">Back</button>
            <span className="text-[10px] uppercase tracking-[0.22em] text-slate-300">Poison & counters</span>
          </div>
          <p className="text-4xl font-black text-emerald-300">{player.poison}</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {['energy', 'experience', 'storm', 'custom'].map((counterKey) => (
              <div key={`${player.id}-${counterKey}`} className="rounded-2xl border border-slate-700 bg-slate-800 p-2">
                <div className="mb-2 flex items-center justify-between text-[10px] uppercase tracking-[0.2em] text-slate-400">
                  <span>{counterKey}</span>
                  <span>{player.counters[counterKey] ?? 0}</span>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => adjustCounterForPlayer(player.id, counterKey, -1)} className="flex-1 rounded-xl bg-slate-700 px-2 py-2 text-sm font-bold text-white">-</button>
                  <button type="button" onClick={() => adjustCounterForPlayer(player.id, counterKey, 1)} className="flex-1 rounded-xl bg-slate-700 px-2 py-2 text-sm font-bold text-white">+</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (currentView === 'commander') {
      return (
        <div key={player.id} className="mb-4 rounded-[2rem] border border-orange-400/80 bg-slate-900 p-4 shadow-[0_0_0_2px_rgba(251,146,60,0.35)]">
          <div className="mb-3 flex items-center justify-between">
            <button type="button" onClick={() => setPlayerTileView(player.id, 'front')} className="rounded-full border border-slate-600 bg-slate-800 px-2 py-1 text-[10px] uppercase tracking-[0.2em] text-slate-200">Back</button>
            <span className="text-[10px] uppercase tracking-[0.22em] text-rose-200">Commander damage</span>
          </div>
          <div className="mb-3 text-3xl font-black text-rose-200">Total {totalCommanderDamage}</div>
          <div className="space-y-2">
            {opponents.length === 0 ? (
              <p className="text-sm text-slate-400">No opponents available.</p>
            ) : (
              opponents.map((opponent) => (
                <div key={`${player.id}-${opponent.id}`} className="rounded-2xl border border-slate-700 bg-slate-800 p-3">
                  <div className="mb-2 flex items-center justify-between text-sm text-slate-200">
                    <span>{opponent.name}</span>
                    <span className="font-bold text-rose-200">{player.commanderDamage[opponent.id] ?? 0}</span>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => adjustCommanderDamageForPlayer(player.id, opponent.id, -1)} className="flex-1 rounded-xl border border-slate-600 bg-slate-700 px-2 py-2 text-sm font-semibold text-white">-1</button>
                    <button type="button" onClick={() => adjustCommanderDamageForPlayer(player.id, opponent.id, 1)} className="flex-1 rounded-xl border border-rose-500/50 bg-rose-500/15 px-2 py-2 text-sm font-semibold text-rose-100">+1</button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      );
    }

    return (
      <div
        key={player.id}
        draggable
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = 'move';
          setDraggingPlayerId(player.id);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDrop={() => {
          if (draggingPlayerId && draggingPlayerId !== player.id) {
            reorderPlayers(draggingPlayerId, player.id);
          }
          setDraggingPlayerId(null);
        }}
        className="relative mb-4 rounded-[2rem] border border-orange-400/80 bg-[linear-gradient(135deg,rgba(45,40,35,0.92),rgba(71,65,56,0.96),rgba(41,52,56,0.94))] p-4 shadow-[0_0_0_2px_rgba(251,146,60,0.35)]"
      >
        <button
          type="button"
          onClick={(event) => {
            const bounds = event.currentTarget.getBoundingClientRect();
            const isUpperHalf = event.clientY < bounds.top + bounds.height / 2;
            adjustPlayerMetricForPlayer(player.id, 'life', isUpperHalf ? 1 : -1);
          }}
          className="absolute inset-0 z-10 rounded-[2rem] bg-transparent"
          aria-label={`Adjust life for ${player.name}`}
        />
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
              className="relative z-20 rounded-full border border-slate-200/70 bg-white/10 px-2 py-1 text-xs font-bold text-slate-100"
            >
              ⋮⋮
            </button>
            <div>
              <div className="text-[10px] uppercase tracking-[0.22em] text-orange-100/80">Player {player.seat}</div>
              <div className="mt-1 text-2xl font-black text-white">{player.name}</div>
            </div>
          </div>
          <button type="button" onClick={() => setPlayerTileView(player.id, 'poison')} className="relative z-20 rounded-full border border-white/80 bg-white/10 px-3 py-2 text-lg font-black text-emerald-200">{player.poison}</button>
        </div>

        <div className="relative z-0 flex flex-col items-center justify-center py-6">
          <div className="relative z-0 text-[6rem] font-black leading-none tracking-[-0.08em] text-slate-100">{player.life}</div>
        </div>

        <div className="mt-2 flex items-center justify-between gap-3">
          <button type="button" onClick={() => setPlayerTileView(player.id, 'commander')} className="relative z-20 rounded-full border border-rose-300/60 bg-rose-500/10 px-3 py-2 text-[10px] uppercase tracking-[0.2em] text-rose-100">{totalCommanderDamage} dmg</button>
          <button type="button" onClick={() => resetPlayerState(player.id)} className="relative z-20 rounded-full border border-slate-300/60 bg-white/10 px-3 py-2 text-[10px] uppercase tracking-[0.2em] text-slate-100">Reset</button>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-950 px-4 py-5 text-white">
      <div className="mx-auto max-w-md">
        <header className="mb-4 rounded-2xl border border-slate-700 bg-slate-900 p-4">
          <p className="text-xs uppercase tracking-[0.25em] text-cyan-300">Mobile join</p>
          <h1 className="mt-2 text-3xl font-black">MTG Tracker</h1>
        </header>

        <div className="mb-4 rounded-2xl border border-slate-700 bg-slate-900 p-4">
          <label className="mb-2 block text-xs uppercase tracking-[0.20em] text-slate-400">Host URL</label>
          <div className="flex gap-2">
            <input
              className="flex-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-white outline-none"
              value={hostUrl}
              onChange={(event) => setHostUrl(event.target.value)}
            />
            <Button onClick={connect}>Join</Button>
          </div>

          <div className="mt-3 flex gap-2">
            <Button className="flex-1" variant="secondary" onClick={() => void discoverHosts()}>Discover</Button>
            <Button className="flex-1" variant="secondary" onClick={() => setHostUrl(DEFAULT_HOST_URL)}>Reset</Button>
          </div>

          {discoveredHosts.length > 0 && (
            <div className="mt-3 space-y-2">
              <p className="text-xs uppercase tracking-[0.20em] text-slate-400">Discovered hosts</p>
              {discoveredHosts.map((candidate) => (
                <button
                  key={candidate}
                  type="button"
                  className="block w-full rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-2 text-left text-sm text-cyan-100"
                  onClick={() => setHostUrl(candidate)}
                >
                  {candidate}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mb-4 rounded-2xl border border-slate-700 bg-slate-900 p-4 text-sm text-slate-200">
          <p className="mb-2 text-xs uppercase tracking-[0.20em] text-slate-400">Install on mobile</p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>Open this page in the browser.</li>
            <li>Tap the browser menu.</li>
            <li>Select Add to Home Screen.</li>
            <li>Use the installed app to join the host automatically.</li>
          </ol>
        </div>

        <div className="mb-4 rounded-2xl border border-slate-700 bg-slate-900 p-4">
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="text-xs uppercase tracking-[0.18em] text-cyan-300">Session vault</p>
            <span className="text-[10px] text-slate-400">{history.length} saved</span>
          </div>
          <div className="flex gap-2">
            <Button className="flex-1" variant="secondary" onClick={() => void saveSnapshot()}>Save snapshot</Button>
            <Button className="flex-1" variant="secondary" onClick={saveSession}>Save</Button>
            <Button className="flex-1" variant="secondary" onClick={loadSession}>Load</Button>
          </div>
          {history.length > 0 && (
            <div className="mt-3 space-y-2">
              {history.slice(0, 4).map((snapshot) => (
                <button
                  key={snapshot.id}
                  type="button"
                  className="block w-full rounded-xl border border-slate-600 bg-slate-800 px-3 py-2 text-left text-xs text-slate-200"
                  onClick={() => void restoreSnapshot(snapshot.id)}
                >
                  {new Date(snapshot.savedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mb-4 rounded-2xl border border-slate-700 bg-slate-900 p-4">
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="text-xs uppercase tracking-[0.18em] text-cyan-300">Card lookup</p>
            <span className="text-[10px] text-slate-400">{cardStatus || 'Ready'}</span>
          </div>
          <div className="flex gap-2">
            <input
              className="flex-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-white"
              placeholder="Search card"
              value={cardQuery}
              onChange={(event) => setCardQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  void handleCardSearch(cardQuery);
                }
              }}
            />
            <Button onClick={() => void handleCardSearch(cardQuery)}>Go</Button>
          </div>

          {cardResults.length > 0 && (
            <div className="mt-3 space-y-3">
              <div className="space-y-2">
                {cardResults.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    className={`block w-full rounded-xl border px-3 py-2 text-left ${selectedCard?.id === card.id ? 'border-cyan-500 bg-cyan-500/10 text-cyan-100' : 'border-slate-600 bg-slate-800 text-slate-100'}`}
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

              {selectedCard && (
                <div className="rounded-2xl border border-slate-700 bg-slate-800 p-3">
                  <div className="flex gap-3">
                    {selectedCard.image_uris?.small && (
                      <img src={selectedCard.image_uris.small} alt={selectedCard.name} className="h-24 w-16 rounded-lg border border-slate-600 object-cover" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-white">{selectedCard.name}</div>
                      <div className="text-[10px] uppercase tracking-[0.18em] text-slate-400">
                        {selectedCard.set_name || 'Unknown set'}
                      </div>
                      <div className="mt-2 text-xs text-slate-200">{selectedCard.oracle_text || 'No oracle text available.'}</div>
                    </div>
                  </div>

              <div className="mt-3 rounded-xl bg-slate-900 p-2">
                <p className="mb-2 text-[10px] uppercase tracking-[0.20em] text-slate-400">Relevant rules</p>
                <ul className="space-y-2 text-xs text-slate-200">
                  {buildRuleReferences(selectedCard).map((reference) => (
                    <li key={reference.title} className="rounded-lg bg-slate-800 p-2">
                      <div className="font-semibold text-cyan-200">{reference.title}</div>
                      <div className="mt-1">{reference.summary}</div>
                    </li>
                  ))}
                </ul>
              </div>

              {selectedCard.rulings && selectedCard.rulings.length > 0 && (
                <div className="mt-3 rounded-xl bg-slate-900 p-2">
                  <p className="mb-2 text-[10px] uppercase tracking-[0.20em] text-slate-400">Rulings</p>
                  <ul className="space-y-2 text-xs text-slate-200">
                    {selectedCard.rulings.map((ruling, index) => (
                      <li key={`${selectedCard.id}-ruling-${index}`} className="rounded-lg bg-slate-800 p-2">
                        {ruling.comment}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
                </div>
              )}
            </div>
          )}
        </div>

        {gameState ? (
          <>
            <div className="mb-4 rounded-2xl border border-slate-700 bg-slate-900 p-4">
              <label className="mb-2 block text-xs uppercase tracking-[0.20em] text-slate-400">Player</label>
              <select
                className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-3 text-white"
                value={selectedPlayer?.id ?? gameState.players[0]?.id ?? ''}
                onChange={(event) => setSelectedPlayerId(event.target.value)}
              >
                {gameState.players.map((player: Player) => (
                  <option key={player.id} value={player.id}>
                    {player.name}
                  </option>
                ))}
              </select>
              {selectedPlayer && (
                <div className="mt-3 flex gap-2">
                  <input
                    className="flex-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-white"
                    defaultValue={selectedPlayer.name}
                    onBlur={(event) => renameSelectedPlayer(event.target.value)}
                  />
                  <Button variant="secondary" onClick={() => resetPlayerState(selectedPlayer.id)}>Reset</Button>
                </div>
              )}
            </div>

            {gameState.players.map((player) => renderPlayerTile(player))}

            <div className="mb-4 rounded-2xl border border-slate-700 bg-slate-900 p-4">
              <div className="mb-2 flex items-center justify-between text-slate-300">
                <span className="text-xs uppercase tracking-[0.20em] text-slate-400">Match</span>
                <span className="text-sm font-bold">Turn {gameState.turn}</span>
              </div>

              <div className="space-y-3">
                <label className="block">
                  <span className="mb-1 block text-xs uppercase tracking-[0.20em] text-slate-400">Match name</span>
                  <input
                    value={gameState.gameName}
                    onChange={(event) => sendMessage({ type: 'set-match-name', payload: { gameName: event.target.value } })}
                    className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-white"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="mb-1 block text-xs uppercase tracking-[0.20em] text-slate-400">Default life</span>
                    <input
                      type="number"
                      value={gameState.defaultLife}
                      onChange={(event) => setDefaultLifeValue(Number(event.target.value) || 20)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-white"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs uppercase tracking-[0.20em] text-slate-400">Turn</span>
                    <input
                      type="number"
                      value={gameState.turn}
                      onChange={(event) => sendMessage({ type: 'set-turn', payload: { turn: Number(event.target.value) || 0 } })}
                      className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-white"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="mb-1 block text-xs uppercase tracking-[0.20em] text-slate-400">Round</span>
                    <input
                      type="number"
                      value={gameState.round}
                      onChange={(event) => sendMessage({ type: 'set-round', payload: { round: Math.max(1, Number(event.target.value) || 1) } })}
                      className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-white"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs uppercase tracking-[0.20em] text-slate-400">Phase</span>
                    <select
                      value={gameState.phase}
                      onChange={(event) => setPhaseValue(event.target.value as 'Main' | 'Combat' | 'End' | 'Untap')}
                      className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-white"
                    >
                      {['Untap', 'Main', 'Combat', 'End'].map((phase) => (
                        <option key={phase} value={phase}>{phase}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="flex gap-2">
                  <Button className="flex-1" variant="secondary" onClick={() => sendMessage({ type: 'set-turn', payload: { turn: Math.max(0, gameState.turn - 1) } })}>- Turn</Button>
                  <Button className="flex-1" onClick={() => sendMessage({ type: 'set-turn', payload: { turn: gameState.turn + 1 } })}>+ Turn</Button>
                </div>
                <div className="mt-3 flex gap-2">
                  <Button className="flex-1" onClick={addPlayer}>Add player</Button>
                  <Button className="flex-1" variant="secondary" onClick={saveSession}>Save</Button>
                </div>
                <div className="mt-2 flex gap-2">
                  <Button className="flex-1" variant="secondary" onClick={loadSession}>Load</Button>
                  <Button className="flex-1" variant="danger" onClick={resetMatch}>Reset</Button>
                </div>
              </div>
            </div>

          </>
        ) : (
          <div className="rounded-2xl border border-slate-700 bg-slate-900 p-12 text-center text-slate-300">
            Waiting for the host to share the game state...
          </div>
        )}

        <div className="mt-4 rounded-2xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-3 text-sm text-cyan-100">
          {status}
        </div>
      </div>
    </div>
  );
};

export default App;
