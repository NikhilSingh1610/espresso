import { useEffect, useState } from 'react';
import { db, auth } from '../firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, query, orderBy, onSnapshot, where } from 'firebase/firestore';
import FeedCard from './FeedCard';

type Post = {
  id: string;
  text?: string;
  uid?: string;
  displayName?: string | null;
  photoURL?: string | null;
  createdAt?: any;
  imageURL?: string | null;
  likes?: string[];
};

export default function PostFeed() {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubSnapshot: (() => void) | null = null;
    let unsubAuth: (() => void) | null = null;

    const start = () => {
      // Fetch pinned posts and recent posts separately to avoid needing a composite index.
      // We'll merge pinned posts on top client-side.
      let pinnedList: Post[] = [];
      let mainList: Post[] = [];

      // Query pinned posts without server-side ordering to avoid requiring a composite index.
      const pinnedQ = query(collection(db, 'posts'), where('pinned', '==', true));
      const mainQ = query(collection(db, 'posts'), orderBy('createdAt', 'desc'));

      const unsubPinned = onSnapshot(pinnedQ, (snap) => {
        pinnedList = snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Post, 'id'>) }));
        // Sort pinned posts client-side by createdAt desc (handles Timestamp or plain numbers)
        pinnedList.sort((a, b) => {
          const at = a.createdAt && typeof a.createdAt.toMillis === 'function' ? a.createdAt.toMillis() : (a.createdAt?.seconds ? a.createdAt.seconds * 1000 : 0);
          const bt = b.createdAt && typeof b.createdAt.toMillis === 'function' ? b.createdAt.toMillis() : (b.createdAt?.seconds ? b.createdAt.seconds * 1000 : 0);
          return bt - at;
        });
        const merged = [...pinnedList, ...mainList.filter(m => !pinnedList.find(p => p.id === m.id))];
        setPosts(merged);
        setLoading(false);
      }, (err) => {
        console.error('Failed to load pinned posts', err);
        setLoading(false);
      });

      const unsubMain = onSnapshot(mainQ, (snap) => {
        mainList = snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Post, 'id'>) }));
        const merged = [...pinnedList, ...mainList.filter(m => !pinnedList.find(p => p.id === m.id))];
        setPosts(merged);
        setLoading(false);
      }, (err) => {
        console.error('Failed to load posts', err);
        setLoading(false);
      });

      // return combined unsubscribe
      unsubSnapshot = () => { try { unsubPinned(); } catch (e) {} try { unsubMain(); } catch (e) {} };
    };

    if (auth.currentUser) {
      start();
    } else {
      unsubAuth = onAuthStateChanged(auth, (user) => {
        if (user) {
          start();
          if (unsubAuth) unsubAuth();
        }
      });
    }

    return () => {
      if (unsubSnapshot) try { unsubSnapshot(); } catch (e) {}
      if (unsubAuth) try { unsubAuth(); } catch (e) {}
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        {[1, 2, 3].map((i) => (
          <div key={i} className="bg-[#1c1917]/40 border border-white/5 rounded-3xl p-6 animate-pulse">
            <div className="flex gap-4">
              <div className="w-10 h-10 bg-white/5 rounded-full"></div>
              <div className="flex-1 space-y-2">
                <div className="w-1/3 h-4 bg-white/5 rounded"></div>
                <div className="w-full h-16 bg-white/5 rounded"></div>
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (!posts.length) return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center bg-[#1c1917]/40 border border-white/5 rounded-3xl backdrop-blur-md">
       <div className="w-16 h-16 bg-gradient-to-br from-orange-500/10 to-amber-500/10 rounded-full flex items-center justify-center mb-4 border border-orange-500/10">
           <svg className="text-orange-500/50" width="28" height="28" viewBox="0 0 24 24" fill="none"><path d="M3 3h18v14H3z" stroke="currentColor" strokeWidth="1.5"/></svg>
       </div>
       <h3 className="text-gray-200 font-semibold text-lg">No posts yet</h3>
       <p className="text-gray-500 text-sm mt-1 max-w-xs">Be the first to brew up a conversation in the group!</p>
    </div>
  );

  return (
    <div className="space-y-6">
      {posts.map(p => (
        <FeedCard 
            key={p.id} 
            id={p.id}
            uid={p.uid}
            text={p.text}
            displayName={p.displayName}
            createdAt={p.createdAt}
            imageURL={p.imageURL}
            likes={p.likes}
        />
      ))}
    </div>
  );
}