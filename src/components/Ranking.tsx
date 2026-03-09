import { useEffect, useMemo, useState } from 'react';
import { db, auth } from '../firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, getDocs, query, where, Timestamp, onSnapshot, doc, setDoc, serverTimestamp } from 'firebase/firestore';

type UserProfile = {
  uid: string;
  displayName?: string | null;
  photoURL?: string | null;
  category?: string | null; // e.g. 'teachers' or 'onlinegames'
};

type RankItem = {
  uid: string;
  displayName: string;
  score: number;
};

const CATEGORIES = ['teachers', 'onlinegames'];

const TEACHERS = [
  { id: 'animay', name: 'Animay Sir' },
  { id: 'harsh', name: 'Harsh Sir' },
  { id: 'cse316', name: 'CSE316' },
  { id: 'netwok', name: 'Netwok' },
];

export default function Ranking() {
  const [scope, setScope] = useState<'weekly' | 'overall'>('weekly');
  const [category, setCategory] = useState<string>(CATEGORIES[0]);
  const [loading, setLoading] = useState(false);
  const [ranks, setRanks] = useState<RankItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [userVote, setUserVote] = useState<string | null>(null);

  // vote counts for interactive polls (category -> counts map)
  const [voteCounts, setVoteCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    // For 'teachers' category we use a votes collection and interactive polling behavior.
    if (category === 'teachers') {
      setLoading(true);
      setError(null);

      let unsubSnapshot: (() => void) | null = null;
      let unsubAuth: (() => void) | null = null;

      const start = () => {
        const votesCol = collection(db, 'rankVotes', category, 'votes');
        const q = query(votesCol);
        unsubSnapshot = onSnapshot(q, (snap) => {
          const counts: Record<string, number> = {};
          snap.docs.forEach(d => {
            const data = d.data() as any;
            const choice = data.choice as string | undefined;
            if (!choice) return;
            counts[choice] = (counts[choice] || 0) + 1;
            // detect current user's vote
            if (auth.currentUser && data.uid === auth.currentUser.uid) {
              setUserVote(choice);
            }
          });
          setVoteCounts(counts);
          // build ranks from teacher list using counts
          const arr: RankItem[] = TEACHERS.map(t => ({ uid: t.id, displayName: t.name, score: counts[t.id] || 0 }));
          arr.sort((a, b) => b.score - a.score);
          setRanks(arr);
          setLoading(false);
        }, (err) => {
          console.error('rank votes listener error', err);
          setError(String(err));
          setLoading(false);
        });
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
    }

    // Default behavior: compute ranks from posts/likes as before
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        // Load users and index by uid (we will use category filter from user profile)
        const usersSnap = await getDocs(collection(db, 'users'));
        const users: Record<string, UserProfile> = {};
        usersSnap.docs.forEach(d => {
          const data = d.data() as any;
          users[d.id] = {
            uid: d.id,
            displayName: data.displayName ?? data.name ?? 'Anonymous',
            photoURL: data.photoURL ?? null,
            category: data.category ?? null,
          };
        });

        // Build post query depending on scope
        const postsCol = collection(db, 'posts');
        let postsQuery = query(postsCol);
        if (scope === 'weekly') {
          const now = Date.now();
          const weekAgo = new Date(now - 7 * 24 * 60 * 60 * 1000);
          // Firestore stores createdAt as Timestamp; filter by >= weekAgo
          postsQuery = query(postsCol, where('createdAt', '>=', Timestamp.fromDate(weekAgo)));
        }

        const postsSnap = await getDocs(postsQuery);

        // Accumulate scores per uid. Score metric: likes count + 1 per post.
        const map = new Map<string, number>();
        postsSnap.docs.forEach(d => {
          const p = d.data() as any;
          const author = p.uid as string | undefined;
          if (!author) return;
          // skip authors not in selected category (if user record exists)
          const u = users[author];
          if (u && u.category && u.category !== category) return;

          const likes = Array.isArray(p.likes) ? p.likes.length : 0;
          const prev = map.get(author) ?? 0;
          map.set(author, prev + likes + 1);
        });

        const arr: RankItem[] = [];
        for (const [uid, score] of map.entries()) {
          const u = users[uid];
          arr.push({ uid, displayName: u?.displayName ?? uid, score });
        }

        // Sort descending and limit to top 50
        arr.sort((a, b) => b.score - a.score);
        setRanks(arr.slice(0, 50));
      } catch (err: any) {
        console.error('Ranking load error', err);
        setError(err.message || String(err));
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [scope, category]);

  const top = useMemo(() => ranks.slice(0, 10), [ranks]);

  function VoteButton({ teacherId, currentVote }: { teacherId: string; currentVote: string | null }) {
    const isVoted = currentVote === teacherId;

    const handleVote = async () => {
      const user = auth.currentUser;
      if (!user) {
        console.error('Must be signed in to vote');
        return;
      }
      try {
        const voteDoc = doc(db, 'rankVotes', category, 'votes', user.uid);
        await setDoc(voteDoc, {
          uid: user.uid,
          choice: teacherId,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.error('Failed to submit vote', err);
      }
    };

    return (
      <button onClick={handleVote} className={`mt-2 px-3 py-1 rounded-lg ${isVoted ? 'bg-green-600 text-white' : 'bg-orange-500 text-black font-semibold'}`}>
        {isVoted ? 'Voted' : 'Vote'}
      </button>
    );
  }

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <h2 className="text-2xl font-bold mb-3">Rankings</h2>

      <div className="flex gap-3 items-center mb-4">
        <div className="flex items-center gap-2 bg-[#121212] p-1 rounded-lg">
          <button onClick={() => setScope('weekly')} className={`px-3 py-1 rounded-lg ${scope === 'weekly' ? 'bg-orange-500 text-black font-semibold' : 'text-gray-300'}`}>Weekly</button>
          <button onClick={() => setScope('overall')} className={`px-3 py-1 rounded-lg ${scope === 'overall' ? 'bg-orange-500 text-black font-semibold' : 'text-gray-300'}`}>Overall</button>
        </div>

        <div className="ml-auto flex gap-2">
          {CATEGORIES.map(cat => (
            <button key={cat} onClick={() => setCategory(cat)} className={`px-3 py-1 rounded-lg ${category === cat ? 'bg-indigo-600 text-white font-semibold' : 'text-gray-300'}`}>
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="md:col-span-2">
          <div className="bg-[#0e0e0e] rounded-2xl p-4">
            <div className="text-sm text-gray-400 mb-3">Top {ranks.length ? ranks.length : 0} — Showing {scope} scores in <span className="font-medium">{category}</span></div>

            {loading && <div className="text-gray-400">Computing rankings…</div>}
            {error && <div className="text-red-400">{error}</div>}

            {!loading && !ranks.length && !error && (
              <div className="text-gray-500">No ranking data yet for this category.</div>
            )}

            <ul className="space-y-3">
              {ranks.map((r, idx) => (
                <li key={r.uid} className="flex items-center gap-3 p-3 rounded-lg bg-[#121212]">
                  <div className="w-10 text-center font-bold text-lg">#{idx + 1}</div>
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-white font-semibold">{r.displayName ? r.displayName[0] : '?'}</div>
                  <div className="flex-1">
                    <div className="font-semibold">{r.displayName}</div>
                  </div>
                  <div className="text-right flex flex-col items-end">
                    <div className="font-bold text-lg text-orange-400">{r.score}</div>
                    <div className="text-xs text-gray-400">points</div>
                    {category === 'teachers' && (
                      <div className="mt-2">
                        <div className="text-sm text-gray-300">Votes: {voteCounts[r.uid] ?? 0}</div>
                        <VoteButton teacherId={r.uid} currentVote={userVote} />
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <aside className="hidden md:block">
          <div className="bg-[#0e0e0e] rounded-2xl p-4">
            <h4 className="font-semibold mb-3">Top 10</h4>
            <ol className="space-y-2">
              {top.map((t, i) => (
                <li key={t.uid} className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2"><span className="w-6 text-right">{i + 1}.</span> <span className="font-medium">{t.displayName}</span></div>
                  <div className="text-orange-400 font-semibold">{t.score}</div>
                </li>
              ))}
            </ol>
          </div>
        </aside>
      </div>
    </div>
  );
}
