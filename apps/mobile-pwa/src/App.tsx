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

        {gameState && selectedPlayer ? (
          <>
            <div className="mb-4 rounded-2xl border border-slate-700 bg-slate-900 p-4">
              <label className="mb-2 block text-xs uppercase tracking-[0.20em] text-slate-400">Player</label>
              <select
                className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-3 text-white"
                value={selectedPlayer.id}
                onChange={(event) => setSelectedPlayerId(event.target.value)}
              >
                {gameState.players.map((player: Player) => (
                  <option key={player.id} value={player.id}>
                    {player.name}
                  </option>
                ))}
              </select>
              <div className="mt-3 flex gap-2">
                <input
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-white"
                  defaultValue={selectedPlayer.name}
                  onBlur={(event) => renameSelectedPlayer(event.target.value)}
                />
                <Button variant="secondary" onClick={() => resetPlayerState(selectedPlayer.id)}>Reset</Button>
              </div>
              <div className="mt-2 flex gap-2">
                <Button className="flex-1" variant="secondary" onClick={() => sendMessage({ type: 'set-player-seat', payload: { playerId: selectedPlayer.id, seat: Math.max(1, (selectedPlayer.seat ?? 1) - 1) } })}>Seat -</Button>
                <Button className="flex-1" onClick={() => sendMessage({ type: 'set-player-seat', payload: { playerId: selectedPlayer.id, seat: (selectedPlayer.seat ?? 1) + 1 } })}>Seat +</Button>
                <Button variant="secondary" onClick={() => removePlayer(selectedPlayer.id)}>Remove</Button>
              </div>
            </div>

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

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-slate-700 bg-slate-900 p-4">
                <p className="text-xs uppercase tracking-[0.20em] text-slate-400">Life</p>
                <p className="mt-3 text-5xl font-black text-cyan-300">{selectedPlayer.life}</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button className="w-full" variant="secondary" onClick={() => adjustPlayerMetric('life', -1)}>-1</Button>
                  <Button className="w-full" onClick={() => adjustPlayerMetric('life', 1)}>+1</Button>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-700 bg-slate-900 p-4">
                <p className="text-xs uppercase tracking-[0.20em] text-slate-400">Poison</p>
                <p className="mt-3 text-5xl font-black text-emerald-300">{selectedPlayer.poison}</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button className="w-full" variant="secondary" onClick={() => adjustPlayerMetric('poison', -1)}>-1</Button>
                  <Button className="w-full" onClick={() => adjustPlayerMetric('poison', 1)}>+1</Button>
                </div>
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-slate-700 bg-slate-900 p-4">
              <p className="mb-3 text-xs uppercase tracking-[0.20em] text-slate-400">Commander damage</p>
              <div className="space-y-2">
                {gameState.players.filter((player) => player.id !== selectedPlayer.id).map((opponent) => (
                  <div key={opponent.id} className="rounded-xl border border-slate-700 bg-slate-800 p-2">
                    <div className="mb-2 flex items-center justify-between text-sm text-slate-200">
                      <span>{opponent.name}</span>
                      <span className="font-bold text-cyan-200">{selectedPlayer.commanderDamage[opponent.id] ?? 0}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Button className="w-full" variant="secondary" onClick={() => adjustCommanderDamage(opponent.id, -1)}>-1</Button>
                      <Button className="w-full" onClick={() => adjustCommanderDamage(opponent.id, 1)}>+1</Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-slate-700 bg-slate-900 p-4">
              <p className="mb-3 text-xs uppercase tracking-[0.20em] text-slate-400">Counters</p>
              <div className="grid grid-cols-2 gap-2">
                {counterKeys.map((counterKey) => (
                  <div key={counterKey} className="rounded-xl border border-slate-700 bg-slate-800 p-2">
                    <div className="mb-2 flex items-center justify-between text-xs uppercase tracking-[0.15em] text-slate-300">
                      <span>{counterKey}</span>
                      <span>{selectedPlayer.counters[counterKey] ?? 0}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Button className="w-full" variant="secondary" onClick={() => adjustCounter(counterKey, -1)}>-</Button>
                      <Button className="w-full" onClick={() => adjustCounter(counterKey, 1)}>+</Button>
                    </div>
                  </div>
                ))}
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
