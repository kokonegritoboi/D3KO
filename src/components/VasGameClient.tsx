'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
  VAS_BANK,
  VAS_LEVELS,
  VAS_TEMAS,
  VAS_TYPE_LABELS,
  type VasCard,
} from '@/lib/vas-data';
import {
  Check,
  Copy,
  Flame,
  Plus,
  RotateCcw,
  SkipForward,
  Spade,
  Trash2,
  Users,
  X,
} from 'lucide-react';

interface Player {
  id: string;
  name: string;
  puntos: number;
  tragos: number;
}

function shuffleCards<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function VasGameClient() {
  const supabase = createClient();
  const [screen, setScreen] = useState<'setup' | 'play'>('setup');
  const [mode, setMode] = useState<'local' | 'room'>('local');
  const [level, setLevel] = useState<1 | 2 | 3>(2);
  const [selectedTemas, setSelectedTemas] = useState<string[]>([
    'tragos',
    'desmadre',
    'cringe',
    'secretos',
    'coqueteo',
  ]);
  const [sinAlcohol, setSinAlcohol] = useState(false);

  // Jugadores locales
  const [players, setPlayers] = useState<Player[]>([
    { id: 'p1', name: 'Jugador 1', puntos: 0, tragos: 0 },
    { id: 'p2', name: 'Jugador 2', puntos: 0, tragos: 0 },
  ]);
  const [newPlayerName, setNewPlayerName] = useState('');

  // Sala multijugador en Supabase Realtime
  const [roomCode, setRoomCode] = useState('');
  const [joinInput, setJoinInput] = useState('');
  const [roomPeers, setRoomPeers] = useState<string[]>([]);
  const [copiedRoom, setCopiedRoom] = useState(false);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  // Estado de partida
  const [deck, setDeck] = useState<VasCard[]>([]);
  const [cardIdx, setCardIdx] = useState(0);
  const [turnIdx, setTurnIdx] = useState(0);
  const [cardKey, setCardKey] = useState(0);

  const filteredPool = useMemo(() => {
    return VAS_BANK.filter(
      (c) => c.l <= level && (selectedTemas.length === 0 || selectedTemas.includes(c.tema))
    );
  }, [level, selectedTemas]);

  function toggleTema(k: string) {
    setSelectedTemas((prev) =>
      prev.includes(k) ? (prev.length > 1 ? prev.filter((x) => x !== k) : prev) : [...prev, k]
    );
  }

  function addPlayer(e: React.FormEvent) {
    e.preventDefault();
    const n = newPlayerName.trim();
    if (!n) return;
    setPlayers((prev) => [
      ...prev,
      { id: `p-${Date.now()}`, name: n, puntos: 0, tragos: 0 },
    ]);
    setNewPlayerName('');
  }

  function removePlayer(id: string) {
    if (players.length <= 2) return;
    setPlayers((prev) => prev.filter((p) => p.id !== id));
  }

  function startLocalGame() {
    const shuffled = shuffleCards(filteredPool);
    setDeck(shuffled);
    setCardIdx(0);
    setTurnIdx(0);
    setCardKey((k) => k + 1);
    setScreen('play');
  }

  async function joinOrCreateRoom(codeToUse: string, isHost: boolean) {
    const clean = codeToUse.replace(/\D/g, '').slice(0, 4);
    if (clean.length !== 4) return;
    if (channelRef.current) supabase.removeChannel(channelRef.current);

    const {
      data: { user },
    } = await supabase.auth.getUser();
    const myName = user?.email?.split('@')[0] || `Invitado-${Math.floor(10 + Math.random() * 89)}`;

    const ch = supabase.channel(`d3ko-cards-${clean}`, {
      config: { broadcast: { self: false }, presence: { key: myName } },
    });

    ch.on('presence', { event: 'sync' }, () => {
      const state = ch.presenceState();
      setRoomPeers(Object.keys(state));
    });

    ch.on('broadcast', { event: 'state' }, ({ payload }) => {
      if (payload?.deck) setDeck(payload.deck);
      if (typeof payload?.cardIdx === 'number') setCardIdx(payload.cardIdx);
      if (typeof payload?.turnIdx === 'number') setTurnIdx(payload.turnIdx);
      setCardKey((k) => k + 1);
      setScreen('play');
    });

    await ch.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await ch.track({ name: myName, at: Date.now() });
      }
    });

    channelRef.current = ch;
    setRoomCode(clean);

    if (isHost) {
      const shuffled = shuffleCards(filteredPool);
      setDeck(shuffled);
      setCardIdx(0);
      setTurnIdx(0);
      setScreen('play');
      ch.send({
        type: 'broadcast',
        event: 'state',
        payload: { deck: shuffled, cardIdx: 0, turnIdx: 0 },
      });
    } else {
      const shuffled = shuffleCards(filteredPool);
      setDeck(shuffled);
      setScreen('play');
    }
  }

  useEffect(() => {
    return () => {
      if (channelRef.current) supabase.removeChannel(channelRef.current);
    };
  }, [supabase]);

  function nextTurn(outcome: 'ok' | 'drink' | 'skip') {
    if (mode === 'local') {
      setPlayers((prev) =>
        prev.map((p, idx) => {
          if (idx !== turnIdx) return p;
          if (outcome === 'ok') return { ...p, puntos: p.puntos + 1 };
          if (outcome === 'drink') return { ...p, tragos: p.tragos + (currentCard?.d || 1) };
          return p;
        })
      );
    }

    const nextC = cardIdx + 1 >= deck.length ? 0 : cardIdx + 1;
    const nextT = (turnIdx + 1) % Math.max(1, players.length);
    setCardIdx(nextC);
    setTurnIdx(nextT);
    setCardKey((k) => k + 1);

    if (mode === 'room' && channelRef.current) {
      channelRef.current.send({
        type: 'broadcast',
        event: 'state',
        payload: { deck, cardIdx: nextC, turnIdx: nextT },
      });
    }
  }

  const currentCard = deck[cardIdx];
  const currentPlayer = players[turnIdx % Math.max(1, players.length)];

  if (screen === 'play' && currentCard) {
    const typeMeta = VAS_TYPE_LABELS[currentCard.t] || VAS_TYPE_LABELS.solo;
    const cardText = sinAlcohol
      ? currentCard.x.replace(/toma|trago|tragos|shot|shots|vaso/gi, 'castigo')
      : currentCard.x;

    return (
      <main className="mx-auto max-w-2xl px-4 py-6 space-y-5 deko-enter">
        <header className="deko-card flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex items-center gap-2">
            <Spade className="h-4 w-4 text-[#C9F72D]" />
            <span className="text-[11px] font-bold tracking-widest text-[#C9F72D]">
              CARTA {cardIdx + 1} / {deck.length}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {mode === 'room' && roomCode && (
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(roomCode);
                  setCopiedRoom(true);
                  setTimeout(() => setCopiedRoom(false), 1500);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[#C9F72D]/50 px-2.5 py-1 text-[10px] font-bold text-[#C9F72D]"
              >
                {copiedRoom ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                SALA {roomCode} ({roomPeers.length || 1})
              </button>
            )}
            <button
              type="button"
              onClick={() => setScreen('setup')}
              className="inline-flex items-center gap-1 rounded-lg border border-white/20 px-2.5 py-1 text-[10px] text-[#EBF1FF]/75"
            >
              <RotateCcw className="h-3 w-3" />
              Configurar
            </button>
          </div>
        </header>

        {/* Turno actual */}
        <div className="flex items-center justify-between px-1 text-xs">
          <span className="text-[#EBF1FF]/60">
            Turno de:{' '}
            <strong className="text-[#EBF1FF]">
              {mode === 'local' ? currentPlayer?.name : roomPeers[turnIdx % Math.max(1, roomPeers.length)] || 'Grupo'}
            </strong>
          </span>
          <span className="rounded border border-[#067432] px-2 py-0.5 text-[10px] text-[#6ABD45]">
            NIVEL {currentCard.l} · {currentCard.tema.toUpperCase()}
          </span>
        </div>

        {/* Carta animada */}
        <article
          key={cardKey}
          className="deko-card deko-card-pop deko-bracket flex min-h-[290px] flex-col justify-between p-7"
        >
          <div className="flex items-center justify-between">
            <span
              className="rounded-lg border px-2.5 py-1 text-[10px] font-bold tracking-widest"
              style={{ borderColor: typeMeta.color, color: typeMeta.color }}
            >
              [ {typeMeta.label} ]
            </span>
            <span className="text-[11px] font-bold text-[#BD9945]">
              {sinAlcohol ? `${currentCard.d} pts` : `${currentCard.d} ${currentCard.d === 1 ? 'trago' : 'tragos'}`}
            </span>
          </div>

          <p className="disp my-6 text-2xl sm:text-3xl leading-snug text-[#EBF1FF]">{cardText}</p>

          <p className="text-[10px] uppercase tracking-widest text-[#EBF1FF]/45">
            KARTA // MAZO OFICIAL D3KO ({VAS_BANK.length} CARTAS)
          </p>
        </article>

        {/* Botones de acción */}
        <div className="grid grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => nextTurn('drink')}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#BD9945] bg-[#BD9945]/15 py-3.5 text-xs font-bold text-[#BD9945] transition active:scale-[0.97]"
          >
            <X className="h-4 w-4" />
            {sinAlcohol ? 'Castigo' : 'Tomó'}
          </button>
          <button
            type="button"
            onClick={() => nextTurn('skip')}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-white/20 py-3.5 text-xs font-bold text-[#EBF1FF]/75 transition active:scale-[0.97]"
          >
            <SkipForward className="h-4 w-4" />
            Saltar
          </button>
          <button
            type="button"
            onClick={() => nextTurn('ok')}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-[#6ABD45] py-3.5 text-xs font-bold text-black transition active:scale-[0.97]"
          >
            <Check className="h-4 w-4" />
            Cumplió
          </button>
        </div>

        {/* Marcador local */}
        {mode === 'local' && (
          <section className="deko-card p-4">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-[#EBF1FF]/55">
              Marcador
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {players.map((p, idx) => (
                <div
                  key={p.id}
                  className={`rounded-xl border px-3 py-2 text-xs ${
                    idx === turnIdx
                      ? 'border-[#C9F72D] bg-[#C9F72D]/10'
                      : 'border-white/10 bg-black/50'
                  }`}
                >
                  <p className="font-bold truncate">{p.name}</p>
                  <p className="text-[10px] text-[#EBF1FF]/65">
                    OK: <strong className="text-[#6ABD45]">{p.puntos}</strong> ·{' '}
                    {sinAlcohol ? 'Cast.' : 'Tragos'}:{' '}
                    <strong className="text-[#BD9945]">{p.tragos}</strong>
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-6 space-y-6 deko-enter">
      <section className="deko-card deko-bracket p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold tracking-[0.22em] text-[#C9F72D]">
              [ D3KO // JUEGO DE CARTAS NATIVO ]
            </p>
            <h1 className="disp mt-1 text-3xl">MAZO DE FIESTA ({filteredPool.length} CARTAS)</h1>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setMode('local')}
              className={`rounded-xl border px-3.5 py-2 text-[11px] font-bold tracking-wider ${
                mode === 'local'
                  ? 'border-[#6ABD45] bg-[#6ABD45] text-black'
                  : 'border-[#067432] text-[#EBF1FF]/70'
              }`}
            >
              UN SOLO CEL
            </button>
            <button
              type="button"
              onClick={() => setMode('room')}
              className={`rounded-xl border px-3.5 py-2 text-[11px] font-bold tracking-wider ${
                mode === 'room'
                  ? 'border-[#C9F72D] bg-[#C9F72D] text-black'
                  : 'border-[#067432] text-[#EBF1FF]/70'
              }`}
            >
              SALA EN GRUPO
            </button>
          </div>
        </div>

        {/* Niveles */}
        <div className="grid gap-2 sm:grid-cols-3">
          {([1, 2, 3] as const).map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setLevel(lvl)}
              className={`rounded-xl border p-3.5 text-left transition ${
                level === lvl
                  ? 'border-[#C9F72D] bg-[#C9F72D]/10'
                  : 'border-white/15 bg-black/50 hover:border-[#067432]'
              }`}
            >
              <p className="flex items-center gap-1.5 text-xs font-bold text-[#C9F72D]">
                <Flame className="h-3.5 w-3.5" />
                NIVEL {lvl} · {VAS_LEVELS[lvl].title}
              </p>
              <p className="mt-1 text-[10px] text-[#EBF1FF]/65">{VAS_LEVELS[lvl].desc}</p>
            </button>
          ))}
        </div>

        {/* Temas */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#EBF1FF]/60">
              Temas activos ({selectedTemas.length}/{VAS_TEMAS.length})
            </span>
            <label className="flex items-center gap-2 text-[11px] text-[#EBF1FF]/75">
              <input
                type="checkbox"
                checked={sinAlcohol}
                onChange={(e) => setSinAlcohol(e.target.checked)}
                className="accent-[#6ABD45]"
              />
              Modo sin alcohol
            </label>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {VAS_TEMAS.map((t) => {
              const active = selectedTemas.includes(t.k);
              return (
                <button
                  key={t.k}
                  type="button"
                  onClick={() => toggleTema(t.k)}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                    active
                      ? 'border-[#6ABD45] bg-[#6ABD45]/15 text-[#6ABD45]'
                      : 'border-white/15 text-[#EBF1FF]/55'
                  }`}
                >
                  {t.n}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {mode === 'local' ? (
        <section className="deko-card p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#6ABD45]">
            <Users className="h-4 w-4" />
            <h2 className="disp text-lg">JUGADORES ({players.length})</h2>
          </div>

          <form onSubmit={addPlayer} className="flex gap-2">
            <input
              value={newPlayerName}
              onChange={(e) => setNewPlayerName(e.target.value)}
              placeholder="Agregar nombre del jugador..."
              className="flex-1 rounded-xl border border-white/20 bg-black px-3.5 py-2.5 text-xs outline-none focus:border-[#6ABD45]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-[#EBF1FF] px-4 py-2.5 text-xs font-bold text-black"
            >
              <Plus className="h-4 w-4" />
              Sumar
            </button>
          </form>

          <div className="flex flex-wrap gap-2">
            {players.map((p) => (
              <span
                key={p.id}
                className="inline-flex items-center gap-2 rounded-xl border border-[#067432] bg-black px-3 py-1.5 text-xs"
              >
                {p.name}
                {players.length > 2 && (
                  <button
                    type="button"
                    onClick={() => removePlayer(p.id)}
                    className="text-[#EBF1FF]/45 hover:text-[#FF4D2E]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </span>
            ))}
          </div>

          <button
            type="button"
            onClick={startLocalGame}
            disabled={filteredPool.length === 0}
            className="w-full rounded-xl bg-[#C9F72D] py-3.5 text-xs font-bold uppercase tracking-wider text-black transition active:scale-[0.98]"
          >
            Empezar partida ({filteredPool.length} cartas)
          </button>
        </section>
      ) : (
        <section className="deko-card p-6 space-y-4">
          <h2 className="disp text-lg">SALA MULTIJUGADOR EN VIVO</h2>
          <p className="text-xs text-[#EBF1FF]/70">
            Crea una sala de 4 dígitos para sincronizar las cartas en el celular de todos.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => joinOrCreateRoom(String(Math.floor(1000 + Math.random() * 9000)), true)}
              className="rounded-xl bg-[#C9F72D] py-3.5 text-xs font-bold uppercase tracking-wider text-black transition active:scale-[0.98]"
            >
              Crear sala nueva
            </button>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                joinOrCreateRoom(joinInput, false);
              }}
              className="flex gap-2"
            >
              <input
                value={joinInput}
                onChange={(e) => setJoinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="Código 4 dígitos"
                className="flex-1 rounded-xl border border-white/20 bg-black px-3 py-2 text-center font-mono text-sm tracking-widest outline-none focus:border-[#C9F72D]"
              />
              <button
                type="submit"
                disabled={joinInput.length !== 4}
                className="rounded-xl bg-[#6ABD45] px-4 text-xs font-bold uppercase text-black disabled:opacity-35"
              >
                Unirse
              </button>
            </form>
          </div>
        </section>
      )}
    </main>
  );
}
