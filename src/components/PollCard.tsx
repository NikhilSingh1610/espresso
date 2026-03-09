import { useEffect, useState } from 'react';
import { db, auth } from '../firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, query, where, orderBy, limit, onSnapshot, doc, setDoc, serverTimestamp, updateDoc, getDoc, getDocs } from 'firebase/firestore';
import { Lock, CheckCircle2, BarChart3, MoreVertical } from 'lucide-react';

type PollOption = { text: string };
type Poll = { id: string; title?: string; options?: PollOption[]; published?: boolean; locked?: boolean };

export default function PollCard() {
  const [poll, setPoll] = useState<Poll | null>(null);
  const [counts, setCounts] = useState<number[]>([]);
  const [myVote, setMyVote] = useState<number | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [showAdminMenu, setShowAdminMenu] = useState(false);

  // Load latest published poll
  useEffect(() => {
    const q = query(collection(db, 'polls'), where('published', '==', true), orderBy('createdAt', 'desc'), limit(1));

    const fallbackFetch = async () => {
      try {
        const snap = await getDocs(collection(db, 'polls'));
        const docs = snap.docs
          .map(d => ({ id: d.id, data: d.data() }))
          .filter(x => x.data?.published === true)
          .sort((a, b) => {
            const at = a.data?.createdAt && typeof a.data.createdAt.toMillis === 'function' ? a.data.createdAt.toMillis() : 0;
            const bt = b.data?.createdAt && typeof b.data.createdAt.toMillis === 'function' ? b.data.createdAt.toMillis() : 0;
            return bt - at;
          });
        const p = docs[0];
        if (!p) { setPoll(null); setCounts([]); return; }
        setPoll({ id: p.id, title: p.data.title, options: p.data.options ?? [], published: p.data.published, locked: p.data.locked });
        setCounts((p.data.options ?? []).map(() => 0));
      } catch (e) {
        console.error('Fallback poll fetch failed', e);
      }
    };

    const unsub = onSnapshot(q, (snap) => {
      const p = snap.docs[0];
      if (!p) { setPoll(null); setCounts([]); return; }
      const data = p.data();
      setPoll({ id: p.id, title: data.title, options: data.options ?? [], published: data.published, locked: data.locked });
      setCounts((data.options ?? []).map(() => 0));
    }, async (err) => {
      console.error('Failed to load poll', err);
      await fallbackFetch();
    });

    return () => unsub();
  }, []);

  // Subscribe to votes for current poll (attach listener after auth)
  useEffect(() => {
    if (!poll) return;
    let unsubSnapshot: (() => void) | null = null;
    let unsubAuth: (() => void) | null = null;

    const start = () => {
      const votesCol = collection(db, 'polls', poll.id, 'votes');
      unsubSnapshot = onSnapshot(votesCol, (snap) => {
        const newCounts = Array((poll.options ?? []).length).fill(0);
        let my = null as number | null;
        snap.docs.forEach(d => {
          const v = d.data();
          const ix = v.option as number | undefined;
          if (typeof ix === 'number') newCounts[ix] = (newCounts[ix] ?? 0) + 1;
          if (d.id === auth.currentUser?.uid) my = ix ?? null;
        });
        setCounts(newCounts);
        setMyVote(my);
      }, (err) => console.error('Failed to load votes', err));
    };

    if (auth.currentUser) {
      start();
    } else {
      unsubAuth = onAuthStateChanged(auth, (u: any) => {
        if (u) {
          start();
          if (unsubAuth) unsubAuth();
        }
      });
    }

    return () => {
      if (unsubSnapshot) try { unsubSnapshot(); } catch (e) {}
      if (unsubAuth) try { unsubAuth(); } catch (e) {}
    };
  }, [poll]);

  // Admin check
  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) { setIsAdmin(false); return; }
    const unsub = onSnapshot(doc(db, 'users', uid), (snap) => {
      setIsAdmin(!!snap.data()?.isAdmin);
    }, (err) => { console.error('admin check failed', err); setIsAdmin(false); });
    return () => unsub();
  }, []);

  const vote = async (index: number) => {
    const user = auth.currentUser;
    if (!user) return alert('Please sign in to vote');
    if (!poll) return;

    try {
      await user.getIdToken(true);
      const option = Number(index);
      if (!Number.isInteger(option)) return alert('Invalid option selected');

      const voteRef = doc(db, 'polls', poll.id, 'votes', user.uid);
      const existing = await getDoc(voteRef);
      // DEBUG: log the vote path and current auth UID so we can diagnose permission issues
      try {
        console.debug('Poll vote attempt', { votePath: `polls/${poll.id}/votes/${user.uid}`, authUid: auth.currentUser?.uid, option: option });
      } catch (e) {
        // ignore logging errors
      }
      if (existing.exists()) {
        return alert('You have already voted and cannot change your vote.');
      }

      // Write the vote document with ID == auth.uid (required by rules)
      await setDoc(voteRef, { option, createdAt: serverTimestamp() });
    } catch (err: any) {
      console.error('Vote failed', err);
      // Show the Firestore error code/message to help debug permission issues
      const code = err?.code || err?.message || String(err);
      alert(`Vote failed: ${code}`);
    }
  };

  const togglePublish = async () => {
    if (!poll) return;
    try {
      await updateDoc(doc(db, 'polls', poll.id), { published: !poll.published });
      setShowAdminMenu(false);
    } catch (err) {
      console.error('Failed to change publish', err);
      alert('Failed to update poll');
    }
  };

  const toggleLock = async () => {
    if (!poll) return;
    try {
      await updateDoc(doc(db, 'polls', poll.id), { locked: !poll.locked });
      setShowAdminMenu(false);
    } catch (err) {
      console.error('Failed to change lock', err);
      alert('Failed to update poll lock');
    }
  };

  if (!poll) return null;

  const total = counts.reduce((a,b) => a + b, 0);
  const hasVoted = myVote !== null;

  return (
    <div className="bg-white/5 backdrop-blur-sm rounded-2xl border border-white/10 p-6 mb-6">
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-blue-600 rounded-lg flex items-center justify-center">
            <BarChart3 className="w-4 h-4 text-white" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-white">{poll.title}</h3>
            <div className="flex items-center gap-2 mt-1">
              {poll.locked && (
                <div className="flex items-center gap-1 text-xs text-amber-400">
                  <Lock className="w-3 h-3" />
                  Locked
                </div>
              )}
              {hasVoted && (
                <div className="flex items-center gap-1 text-xs text-green-400">
                  <CheckCircle2 className="w-3 h-3" />
                  Voted
                </div>
              )}
            </div>
          </div>
        </div>

        {isAdmin && (
          <div className="relative">
            <button 
              onClick={() => setShowAdminMenu(!showAdminMenu)}
              className="p-2 hover:bg-white/10 rounded-lg transition-colors"
            >
              <MoreVertical className="w-4 h-4 text-gray-400" />
            </button>
            
            {showAdminMenu && (
              <div className="absolute right-0 top-full mt-1 bg-gray-800 border border-gray-700 rounded-lg py-1 z-10 min-w-[140px]">
                <button 
                  onClick={togglePublish}
                  className="w-full px-3 py-2 text-sm text-left hover:bg-white/10 text-white"
                >
                  {poll.published ? 'Unpublish' : 'Publish'}
                </button>
                <button 
                  onClick={toggleLock}
                  className="w-full px-3 py-2 text-sm text-left hover:bg-white/10 text-white"
                >
                  {poll.locked ? 'Unlock' : 'Lock'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Poll Options */}
      <div className="space-y-3">
        {(poll.options ?? []).map((opt, i) => {
          const pct = total ? Math.round((counts[i] / total) * 100) : 0;
          const voted = myVote === i;
          
          return (
            <div 
              key={i}
              className={`
                relative bg-white/5 rounded-xl p-4 border transition-all duration-200
                ${voted ? 'border-blue-500/50 bg-blue-500/10' : 'border-white/5'}
                ${!poll.locked && !hasVoted ? 'cursor-pointer hover:bg-white/10 hover:border-white/20' : ''}
              `}
              onClick={async () => {
                if (poll.locked || hasVoted) return;
                await vote(i);
              }}
            >
              <div className="flex items-center justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 mb-2">
                    <div className={`w-2 h-2 rounded-full flex-shrink-0 ${
                      voted ? 'bg-blue-400' : 'bg-gray-500'
                    }`} />
                    <span className={`text-sm truncate ${
                      voted ? 'text-blue-300' : 'text-white'
                    }`}>
                      {opt.text}
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full bg-white/10 rounded-full h-1.5 overflow-hidden">
                    <div 
                      className="h-1.5 bg-gradient-to-r from-blue-500 to-blue-400 rounded-full transition-all duration-500 ease-out"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {/* Percentage */}
                <div className="text-sm font-medium text-gray-300 w-12 text-right">
                  {pct}%
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Total Votes - Minimal */}
      {/* {total > 0 && (
        <div className="mt-4 pt-3 border-t border-white/10">
          <div className="text-xs text-gray-400 text-center">
            {total} total vote{total === 1 ? '' : 's'}
          </div>
        </div>
      )} */}
    </div>
  );
}