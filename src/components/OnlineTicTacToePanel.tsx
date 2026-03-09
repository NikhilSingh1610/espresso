import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { Check, Gamepad2, RotateCcw, Users, X } from 'lucide-react';
import { auth, db } from '../firebase';

type OnlineUser = {
  uid: string;
  displayName: string;
  photoURL?: string;
  lastSeen?: Timestamp | null;
};

type ChallengeStatus = 'pending' | 'accepted' | 'declined' | 'cancelled';

type Challenge = {
  id: string;
  fromUid: string;
  toUid: string;
  fromName?: string;
  toName?: string;
  status: ChallengeStatus;
  gameId?: string;
  createdAt?: Timestamp | null;
};

type Cell = '' | 'X' | 'O';
type Turn = 'X' | 'O';
type GameStatus = 'playing' | 'finished';

type GameDoc = {
  id: string;
  xUid: string;
  oUid: string;
  xName?: string;
  oName?: string;
  board: Cell[];
  turn: Turn;
  status: GameStatus;
  winner: Turn | 'draw' | null;
  updatedAt?: Timestamp | null;
};

const ONLINE_WINDOW_MS = 3 * 60 * 1000;

const normalizeText = (value: unknown) => String(value ?? '').trim();

const calculateWinner = (board: Cell[]): Turn | null => {
  const lines = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
  ];

  for (const [a, b, c] of lines) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a] as Turn;
  }
  return null;
};

export default function OnlineTicTacToePanel() {
  const uid = auth.currentUser?.uid;
  const myName = normalizeText(auth.currentUser?.displayName) || 'Player';
  const myPhoto = auth.currentUser?.photoURL || '';

  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);
  const [incomingChallenges, setIncomingChallenges] = useState<Challenge[]>([]);
  const [outgoingChallenges, setOutgoingChallenges] = useState<Challenge[]>([]);
  const [activeGame, setActiveGame] = useState<GameDoc | null>(null);
  const [loadingGame, setLoadingGame] = useState(true);
  const [actionError, setActionError] = useState('');
  const [busyKey, setBusyKey] = useState('');

  useEffect(() => {
    if (!uid) return;

    const userRef = doc(db, 'users', uid);

    const setPresence = async (online: boolean) => {
      try {
        await setDoc(
          userRef,
          {
            uid,
            displayName: myName,
            photoURL: myPhoto || null,
            online,
            lastSeen: serverTimestamp(),
          },
          { merge: true }
        );
      } catch (error) {
        console.error('Failed to update presence', error);
      }
    };

    void setPresence(true);
    const timer = window.setInterval(() => {
      void setPresence(true);
    }, 45000);

    const onBeforeUnload = () => {
      void updateDoc(userRef, { online: false, lastSeen: serverTimestamp() }).catch(() => undefined);
    };

    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      clearInterval(timer);
      window.removeEventListener('beforeunload', onBeforeUnload);
      void setPresence(false);
    };
  }, [uid, myName, myPhoto]);

  useEffect(() => {
    if (!uid) return;

    const q = query(collection(db, 'users'), where('online', '==', true), limit(40));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const now = Date.now();
        const users = snap.docs
          .map((docSnap) => {
            const row = docSnap.data() as Partial<OnlineUser>;
            return {
              uid: docSnap.id,
              displayName: normalizeText(row.displayName) || 'User',
              photoURL: row.photoURL,
              lastSeen: row.lastSeen,
            };
          })
          .filter((user) => user.uid !== uid)
          .filter((user) => {
            const seen = user.lastSeen?.toDate?.().getTime?.();
            if (!seen) return true;
            return now - seen <= ONLINE_WINDOW_MS;
          })
          .sort((a, b) => a.displayName.localeCompare(b.displayName));

        setOnlineUsers(users);
      },
      (error) => {
        console.error('Failed to read online users', error);
      }
    );

    return () => unsub();
  }, [uid]);

  useEffect(() => {
    if (!uid) return;

    const incomingQ = query(collection(db, 'ticTacToeChallenges'), where('toUid', '==', uid), limit(25));
    const outgoingQ = query(collection(db, 'ticTacToeChallenges'), where('fromUid', '==', uid), limit(25));

    const unsubIncoming = onSnapshot(incomingQ, (snap) => {
      const rows = snap.docs
        .map((docSnap) => ({ id: docSnap.id, ...(docSnap.data() as Omit<Challenge, 'id'>) }))
        .filter((item) => item.status === 'pending')
        .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      setIncomingChallenges(rows);
    });

    const unsubOutgoing = onSnapshot(outgoingQ, (snap) => {
      const rows = snap.docs
        .map((docSnap) => ({ id: docSnap.id, ...(docSnap.data() as Omit<Challenge, 'id'>) }))
        .filter((item) => item.status === 'pending')
        .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      setOutgoingChallenges(rows);
    });

    return () => {
      unsubIncoming();
      unsubOutgoing();
    };
  }, [uid]);

  useEffect(() => {
    if (!uid) return;

    setLoadingGame(true);
    let xGames: GameDoc[] = [];
    let oGames: GameDoc[] = [];

    const applyGames = () => {
      const gameMap = new Map<string, GameDoc>();
      [...xGames, ...oGames].forEach((game) => gameMap.set(game.id, game));
      const games = Array.from(gameMap.values());
      if (!games.length) {
        setActiveGame(null);
        setLoadingGame(false);
        return;
      }

      const playing = games.filter((g) => g.status === 'playing');
      const source = playing.length ? playing : games;
      source.sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0));
      setActiveGame(source[0]);
      setLoadingGame(false);
    };

    const mapDoc = (docId: string, row: Partial<GameDoc>): GameDoc => ({
      id: docId,
      xUid: normalizeText(row.xUid),
      oUid: normalizeText(row.oUid),
      xName: normalizeText(row.xName) || 'Player X',
      oName: normalizeText(row.oName) || 'Player O',
      board: Array.isArray(row.board) && row.board.length === 9 ? (row.board as Cell[]) : Array<Cell>(9).fill(''),
      turn: row.turn === 'O' ? 'O' : 'X',
      status: row.status === 'finished' ? 'finished' : 'playing',
      winner: row.winner === 'X' || row.winner === 'O' || row.winner === 'draw' ? row.winner : null,
      updatedAt: row.updatedAt ?? null,
    });

    const xQ = query(collection(db, 'ticTacToeGames'), where('xUid', '==', uid), limit(20));
    const oQ = query(collection(db, 'ticTacToeGames'), where('oUid', '==', uid), limit(20));

    const unsubX = onSnapshot(
      xQ,
      (snap) => {
        xGames = snap.docs.map((docSnap) => mapDoc(docSnap.id, docSnap.data() as Partial<GameDoc>));
        applyGames();
      },
      (error) => {
        console.error('Failed to read X games', error);
        setLoadingGame(false);
      }
    );

    const unsubO = onSnapshot(
      oQ,
      (snap) => {
        oGames = snap.docs.map((docSnap) => mapDoc(docSnap.id, docSnap.data() as Partial<GameDoc>));
        applyGames();
      },
      (error) => {
        console.error('Failed to read O games', error);
        setLoadingGame(false);
      }
    );

    return () => {
      unsubX();
      unsubO();
    };
  }, [uid]);

  const mySymbol = useMemo<Cell>(() => {
    if (!uid || !activeGame) return '';
    if (activeGame.xUid === uid) return 'X';
    if (activeGame.oUid === uid) return 'O';
    return '';
  }, [uid, activeGame]);

  const canPlay = !!activeGame && activeGame.status === 'playing' && mySymbol === activeGame.turn;

  const hasPendingOutgoingTo = (targetUid: string) => outgoingChallenges.some((item) => item.toUid === targetUid);

  const sendChallenge = async (target: OnlineUser) => {
    if (!uid || !target.uid) return;
    setActionError('');
    const busyId = `challenge:${target.uid}`;
    setBusyKey(busyId);

    try {
      const challengeRef = doc(db, 'ticTacToeChallenges', `${uid}_${target.uid}`);
      await setDoc(
        challengeRef,
        {
          fromUid: uid,
          fromName: myName,
          toUid: target.uid,
          toName: target.displayName,
          status: 'pending',
          gameId: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (error) {
      console.error('Failed to send challenge', error);
      setActionError('Could not send challenge. Please try again.');
    } finally {
      setBusyKey('');
    }
  };

  const respondChallenge = async (challenge: Challenge, accept: boolean) => {
    if (!uid) return;
    setActionError('');
    const busyId = `respond:${challenge.id}`;
    setBusyKey(busyId);

    try {
      if (!accept) {
        await updateDoc(doc(db, 'ticTacToeChallenges', challenge.id), {
          status: 'declined',
          updatedAt: serverTimestamp(),
        });
        return;
      }

      const challengeRef = doc(db, 'ticTacToeChallenges', challenge.id);
      await runTransaction(db, async (tx) => {
        const challengeSnap = await tx.get(challengeRef);
        if (!challengeSnap.exists()) throw new Error('Challenge not found');

        const row = challengeSnap.data() as Challenge;
        if (row.status !== 'pending') throw new Error('Challenge is no longer pending');
        if (row.toUid !== uid) throw new Error('Challenge is not assigned to you');

        const gameId = `${row.fromUid}_${row.toUid}_${Date.now()}`;
        const gameRef = doc(db, 'ticTacToeGames', gameId);

        tx.set(gameRef, {
          xUid: row.fromUid,
          oUid: row.toUid,
          xName: normalizeText(row.fromName) || 'Player X',
          oName: normalizeText(row.toName) || 'Player O',
          board: Array<Cell>(9).fill(''),
          turn: 'X',
          status: 'playing',
          winner: null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.update(challengeRef, {
          status: 'accepted',
          gameId,
          updatedAt: serverTimestamp(),
        });
      });
    } catch (error) {
      console.error('Failed to respond to challenge', error);
      setActionError('Could not start match. Please try again.');
    } finally {
      setBusyKey('');
    }
  };

  const playMove = async (index: number) => {
    if (!uid || !activeGame || !mySymbol || activeGame.status !== 'playing') return;
    if (activeGame.turn !== mySymbol || activeGame.board[index]) return;

    setActionError('');
    setBusyKey(`move:${index}`);
    try {
      const gameRef = doc(db, 'ticTacToeGames', activeGame.id);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(gameRef);
        if (!snap.exists()) throw new Error('Game not found');

        const game = snap.data() as Omit<GameDoc, 'id'>;
        const board = Array.isArray(game.board) && game.board.length === 9 ? ([...game.board] as Cell[]) : Array<Cell>(9).fill('');
        if (game.status !== 'playing') return;
        if (game.turn !== mySymbol) return;
        if (board[index]) return;

        board[index] = mySymbol;
        const winner = calculateWinner(board);
        const isDraw = !winner && board.every((cell) => cell !== '');

        tx.update(gameRef, {
          board,
          turn: mySymbol === 'X' ? 'O' : 'X',
          status: winner || isDraw ? 'finished' : 'playing',
          winner: winner || (isDraw ? 'draw' : null),
          updatedAt: serverTimestamp(),
        });
      });
    } catch (error) {
      console.error('Failed to play move', error);
      setActionError('Move failed. Please retry.');
    } finally {
      setBusyKey('');
    }
  };

  const resetGame = async () => {
    if (!activeGame || !uid) return;
    if (activeGame.xUid !== uid && activeGame.oUid !== uid) return;

    setActionError('');
    setBusyKey('reset');
    try {
      await updateDoc(doc(db, 'ticTacToeGames', activeGame.id), {
        board: Array<Cell>(9).fill(''),
        turn: 'X',
        status: 'playing',
        winner: null,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      console.error('Failed to reset game', error);
      setActionError('Could not reset game.');
    } finally {
      setBusyKey('');
    }
  };

  const statusLabel = useMemo(() => {
    if (!activeGame) return 'No active game yet';
    if (activeGame.status === 'finished') {
      if (activeGame.winner === 'draw') return 'Result: Draw';
      if (activeGame.winner) return `Winner: ${activeGame.winner === 'X' ? activeGame.xName : activeGame.oName}`;
      return 'Game finished';
    }
    return `Turn: ${activeGame.turn === 'X' ? activeGame.xName : activeGame.oName}`;
  }, [activeGame]);

  return (
    <div className="h-[calc(100vh-4rem)] bg-[#1c1917]/55 backdrop-blur-xl rounded-3xl border border-white/5 overflow-hidden flex flex-col shadow-2xl relative">
      <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-indigo-500/40 to-transparent opacity-70" />

      <div className="px-4 py-3 border-b border-white/5 bg-white/5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center">
            <Gamepad2 size={16} className="text-indigo-300" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-gray-100">Online Tic Tac Toe</h3>
            <p className="text-[11px] text-gray-500">Challenge online players</p>
          </div>
        </div>
        <span className="text-[11px] text-indigo-300/80">Multiplayer</span>
      </div>

      <div className="p-3 space-y-3 overflow-y-auto custom-scrollbar flex-1">
        {actionError && (
          <div className="text-xs text-red-300 bg-red-950/20 border border-red-400/20 rounded-xl px-3 py-2">
            {actionError}
          </div>
        )}

        <section className="rounded-2xl border border-white/10 bg-black/25 p-3">
          <div className="flex items-center gap-2 mb-2">
            <Users size={14} className="text-emerald-300" />
            <h4 className="text-xs font-semibold tracking-wide uppercase text-gray-300">Online Users</h4>
          </div>

          {onlineUsers.length === 0 ? (
            <p className="text-xs text-gray-500">No online users available right now.</p>
          ) : (
            <div className="space-y-2">
              {onlineUsers.map((user) => {
                const alreadyPending = hasPendingOutgoingTo(user.uid);
                const busy = busyKey === `challenge:${user.uid}`;
                return (
                  <div key={user.uid} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 rounded-full overflow-hidden border border-white/10 bg-black/40">
                        {user.photoURL ? (
                          <img src={user.photoURL} alt={user.displayName} className="w-full h-full object-cover" />
                        ) : (
                          <img
                            src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(user.uid)}`}
                            alt={user.displayName}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <p className="text-xs text-gray-200 truncate">{user.displayName}</p>
                    </div>
                    <button
                      type="button"
                      disabled={alreadyPending || busy}
                      onClick={() => sendChallenge(user)}
                      className="text-[11px] px-2 py-1 rounded-lg border border-indigo-400/30 text-indigo-200 bg-indigo-500/10 hover:bg-indigo-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {alreadyPending ? 'Pending' : busy ? 'Sending...' : 'Challenge'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-white/10 bg-black/25 p-3">
          <h4 className="text-xs font-semibold tracking-wide uppercase text-gray-300 mb-2">Incoming Challenges</h4>
          {incomingChallenges.length === 0 ? (
            <p className="text-xs text-gray-500">No pending challenges.</p>
          ) : (
            <div className="space-y-2">
              {incomingChallenges.map((challenge) => {
                const busy = busyKey === `respond:${challenge.id}`;
                return (
                  <div key={challenge.id} className="rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2">
                    <p className="text-xs text-gray-200 truncate mb-2">
                      <span className="text-indigo-300">{normalizeText(challenge.fromName) || 'Player'}</span> challenged you
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => respondChallenge(challenge, true)}
                        className="flex-1 text-[11px] px-2 py-1.5 rounded-lg border border-emerald-400/30 text-emerald-200 bg-emerald-500/10 hover:bg-emerald-500/20 disabled:opacity-50"
                      >
                        <span className="inline-flex items-center gap-1">
                          <Check size={12} /> Accept
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => respondChallenge(challenge, false)}
                        className="flex-1 text-[11px] px-2 py-1.5 rounded-lg border border-red-400/30 text-red-200 bg-red-500/10 hover:bg-red-500/20 disabled:opacity-50"
                      >
                        <span className="inline-flex items-center gap-1">
                          <X size={12} /> Decline
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-white/10 bg-black/30 p-3">
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-xs font-semibold tracking-wide uppercase text-gray-300">Current Match</h4>
            {activeGame?.status === 'finished' && (
              <button
                type="button"
                onClick={resetGame}
                disabled={busyKey === 'reset'}
                className="text-[11px] px-2 py-1 rounded-lg border border-orange-400/30 text-orange-200 bg-orange-500/10 hover:bg-orange-500/20 disabled:opacity-50"
              >
                <span className="inline-flex items-center gap-1">
                  <RotateCcw size={12} /> Rematch
                </span>
              </button>
            )}
          </div>

          {loadingGame ? (
            <p className="text-xs text-gray-500">Loading game...</p>
          ) : !activeGame ? (
            <p className="text-xs text-gray-500">Accept a challenge to start playing.</p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2 mb-3">
                {activeGame.board.map((cell, index) => {
                  const disabled = !canPlay || !!cell || busyKey.startsWith('move:');
                  return (
                    <button
                      key={`${activeGame.id}-${index}`}
                      type="button"
                      disabled={disabled}
                      onClick={() => playMove(index)}
                      className="h-14 rounded-xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.06] disabled:hover:bg-white/[0.03] text-xl font-bold text-gray-100 disabled:opacity-70"
                    >
                      {cell === 'X' ? <span className="text-orange-300">X</span> : cell === 'O' ? <span className="text-cyan-300">O</span> : ''}
                    </button>
                  );
                })}
              </div>

              <p className="text-xs text-gray-400">{statusLabel}</p>
              {mySymbol && activeGame.status === 'playing' && (
                <p className="text-[11px] text-gray-500 mt-1">
                  You are <span className="text-gray-300 font-semibold">{mySymbol}</span>
                  {canPlay ? ' • Your turn' : ' • Waiting for opponent'}
                </p>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
