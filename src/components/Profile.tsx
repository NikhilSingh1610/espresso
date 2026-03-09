import { useEffect, useState } from 'react';
import { auth, db } from '../firebase';
import { updateProfile } from 'firebase/auth';
import { doc, getDoc, setDoc, collection, query, where, orderBy, onSnapshot, getDocs, addDoc, serverTimestamp } from 'firebase/firestore';
import FeedCard from './FeedCard';

const AVATARS = [
  'sticker-1','sticker-2','sticker-3','sticker-4','sticker-5',
  'sticker-6','sticker-7','sticker-8','sticker-9','sticker-10'
];

function buildAvatarUrl(id: string) {
  if (id === 'admin-animated') {
    return 'https://media2.giphy.com/media/v1.Y2lkPTc5MGI3NjExdjE4NnRjNzQ3MHE5NHQ1N3ZnbWk3ZmVuNnY4azUxcjdpd3NkZzNnNCZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/gXXFrjHFJIMoqKr8UT/giphy.gif';
  }
  return `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(id)}`;
}

export default function Profile() {
  const [loadingBio, setLoadingBio] = useState(true);
  const [posts, setPosts] = useState<any[]>([]);
  const [selectedAvatar, setSelectedAvatar] = useState<string | null>(null);
  
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminMsg, setAdminMsg] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [adminReplies, setAdminReplies] = useState<any[]>([]);
  const user = auth.currentUser;

  useEffect(() => {
    if (!user) {
      setLoadingBio(false);
      return;
    }
    const ref = doc(db, 'users', user.uid);
    getDoc(ref).then(snap => {
      if (snap.exists()) {
        const data = snap.data() as any;
        if (data.avatar?.id) setSelectedAvatar(data.avatar.id);
        if (data.role === 'admin' || data.isAdmin === true) setIsAdmin(true);
      }
    }).catch(err => console.error('Failed to load profile', err)).finally(() => setLoadingBio(false));
  }, [user]);

  // Listen for admin replies to messages this user sent
  useEffect(() => {
    if (!user) return;
    const col = collection(db, 'adminMessages');
    const q = query(col, where('uid', '==', user.uid));
    const unsub = onSnapshot(q, (snap) => {
      const loaded = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
      // Keep only messages that have a reply object (admin replied)
      const replied = loaded.filter(m => m.reply).map(m => ({ id: m.id, ...m }));
      // sort by reply.createdAt or message createdAt
      replied.sort((a, b) => {
        const ta = a.reply?.createdAt?.seconds ? a.reply.createdAt.seconds * 1000 : (a.createdAt?.seconds ? a.createdAt.seconds * 1000 : 0);
        const tb = b.reply?.createdAt?.seconds ? b.reply.createdAt.seconds * 1000 : (b.createdAt?.seconds ? b.createdAt.seconds * 1000 : 0);
        return tb - ta;
      });
      setAdminReplies(replied);
    }, (err) => {
      console.error('Failed to listen for admin replies', err);
    });

    return () => unsub();
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const postsCol = collection(db, 'posts');
    const primaryQuery = query(postsCol, where('uid', '==', user.uid), orderBy('createdAt', 'desc'));

    // Fallback: when the composite index is building, Firestore will throw a
    // "requires an index" error inside the onSnapshot listener. In that case
    // fetch the user's posts without the orderBy and sort client-side.
    const fallbackFetch = async () => {
      try {
        const q = query(postsCol, where('uid', '==', user.uid));
        const snap = await getDocs(q);
        const loaded = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
        // client-side sort by createdAt desc (handle missing timestamps)
        loaded.sort((a, b) => {
          const ta = a.createdAt?.seconds ? a.createdAt.seconds * 1000 : (a.createdAt ? new Date(a.createdAt).getTime() : 0);
          const tb = b.createdAt?.seconds ? b.createdAt.seconds * 1000 : (b.createdAt ? new Date(b.createdAt).getTime() : 0);
          return tb - ta;
        });
        setPosts(loaded);
      } catch (err) {
        console.error('Fallback fetch failed', err);
      }
    };

    const unsub = onSnapshot(primaryQuery, (snap) => {
      setPosts(snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })));
    }, (err: any) => {
      // If the error indicates an index is required/building, fall back.
      console.warn('Primary posts listener error, attempting fallback:', err?.message || err);
      if (err && /requires an index|index.*building/i.test(String(err.message || err))) {
        void fallbackFetch();
      } else {
        console.error('Failed to load user posts', err);
      }
    });

    return () => unsub();
  }, [user]);


  const saveAvatar = async (id: string | null) => {
    if (!user) return;
    try {
      if (!id) return;

      // Load current users/{uid} doc for debugging and policy checks
      const uref = doc(db, 'users', user.uid);
      const usnap = await getDoc(uref);
      console.debug('Current user doc before avatar update', usnap.exists() ? usnap.data() : null);

      // If the user is requesting the special admin animated avatar, verify policy locally
      if (id === 'admin-animated') {
        const data = usnap.exists() ? (usnap.data() as any) : {};
        const isExclusive = !!data?.exclusive;
        if (!isExclusive) {
          // This will be rejected by security rules unless the user has 'exclusive' true.
          alert('The animated admin avatar is restricted. To use it, set the `exclusive` flag on your user profile in Firestore (or ask an existing admin to grant it).');
          return;
        }
      }

      const url = buildAvatarUrl(id);
      await setDoc(doc(db, 'users', user.uid), { avatar: { id, url } }, { merge: true });
      try { await updateProfile(auth.currentUser!, { photoURL: url }); } catch (e) { console.warn('Auth profile update failed', e); }
      setSelectedAvatar(id);
    } catch (err) {
      console.error('Failed to save avatar', err);
      const anyErr = err as any;
      const code = anyErr?.code ? anyErr.code : null;
      const msg = anyErr?.message ? anyErr.message : String(err);
      alert(code ? `Failed to save avatar: ${code}: ${msg}` : `Failed to save avatar: ${msg}`);
    }
  };

  

  if (!user) {
    return (
      <div className="p-6 max-w-3xl mx-auto">
        <h2 className="text-xl font-semibold mb-2">Profile</h2>
        <div className="text-gray-400">Please sign in to view and edit your profile.</div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-2xl font-bold">Your Profile</h2>
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-full overflow-hidden bg-[#0c0a09]">
            {auth.currentUser?.photoURL ? (
              <img src={auth.currentUser.photoURL} alt="avatar" className="w-full h-full object-cover" />
            ) : (
              <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${auth.currentUser?.email}`} alt="avatar" className="w-full h-full object-cover" />
            )}
          </div>
        </div>
      </div>

      {/* <div className="bg-[#0e0e0e] rounded-2xl p-4 mb-6">
        <div className="mb-2 text-sm text-gray-400">Bio</div>
        <textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={4} className="w-full p-3 rounded-lg bg-[#0b0b0b]/50 text-gray-200" placeholder="Tell others about yourself..." />
        <div className="flex items-center gap-3 mt-3">
          <button onClick={saveBio} disabled={saving} className="px-4 py-2 bg-orange-500 text-black rounded-lg font-semibold">{saving ? 'Saving…' : 'Save Bio'}</button>
          <div className="text-sm text-gray-400">{loadingBio ? 'Loading...' : 'Bio saved to your profile.'}</div>
        </div>
      </div> */}
      <div className="bg-[#0e0e0e] rounded-2xl p-4 mb-6">
        <div className="mb-2 text-sm text-gray-400">Message Admin</div>
        <textarea value={adminMsg} onChange={(e) => setAdminMsg(e.target.value)} rows={4} className="w-full p-3 rounded-lg bg-[#0b0b0b]/50 text-gray-200" placeholder="Send a message to the admin." />
        <div className="flex items-center gap-3 mt-3">
          <button onClick={async () => {
            if (!user) return alert('Sign in to send a message');
            if (!adminMsg.trim()) return;
            setSendingMsg(true);
            try {
              await addDoc(collection(db, 'adminMessages'), {
                uid: user.uid,
                displayName: user.displayName || 'Anonymous',
                text: adminMsg.trim(),
                createdAt: serverTimestamp(),
                read: false
              });
              setAdminMsg('');
              alert('Message sent to admin.');
            } catch (err) {
              console.error('Failed to send admin message', err);
              alert('Failed to send message. See console.');
            } finally {
              setSendingMsg(false);
            }
          }} disabled={sendingMsg} className="px-4 py-2 bg-orange-500 text-black rounded-lg font-semibold">{sendingMsg ? 'Sending…' : 'Send to Admin'}</button>
          <div className="text-sm text-gray-400">{loadingBio ? 'Loading...' : 'Messages go only to admins.'}</div>
        </div>
      </div>

      <div className="bg-[#0e0e0e] rounded-2xl p-4 mb-6">
        <div className="mb-2 text-sm text-gray-400">Avatar</div>
        <div className="grid grid-cols-5 gap-2 mb-3">
          {AVATARS.map(a => {
            const url = buildAvatarUrl(a);
            return (
              <button key={a} type="button" onClick={() => void saveAvatar(a)} className={`rounded p-1 border ${selectedAvatar === a ? 'ring-2 ring-orange-400' : 'border-transparent'}`}>
                <img src={url} alt={a} className="w-12 h-12 object-cover rounded" />
              </button>
            );
          })}
          {/* admin animated option */}
          {isAdmin && (
            <button type="button" onClick={() => void saveAvatar('admin-animated')} className={`rounded p-1 border ${selectedAvatar === 'admin-animated' ? 'ring-2 ring-orange-400' : 'border-transparent'}`}>
              <img src={buildAvatarUrl('admin-animated')} alt="admin-gif" className="w-12 h-12 object-cover rounded" />
            </button>
          )}
        </div>
        <div className="text-sm text-gray-400 mb-2">Selected: {selectedAvatar ?? 'default'}</div>
        {/* Dev helper: allow admin email or admins to set `exclusive` flag so they can use animated avatar */}
        {(isAdmin || user?.email === 'admin@123.com') && (
          <div className="mt-3">
            <button type="button" onClick={async () => {
              try {
                await setDoc(doc(db, 'users', user.uid), { exclusive: true }, { merge: true });
                alert('exclusive flag set on your user doc — you can now choose the animated avatar');
              } catch (err) {
                console.error('Failed to set exclusive flag', err);
                alert('Failed to set exclusive flag. See console for details.');
              }
            }} className="px-3 py-2 bg-purple-600 text-white rounded text-sm">Enable animated avatar (dev)</button>
          </div>
        )}
      </div>
      {adminReplies.length > 0 && (
        <div className="bg-[#0e0e0e] rounded-2xl p-4 mb-6">
          <div className="mb-2 text-sm text-gray-400">Replies from Admins</div>
          <div className="space-y-3">
            {adminReplies.map(r => (
              <div key={r.id} className="p-3 bg-gray-900 rounded border border-gray-700">
                <div className="text-xs text-gray-400">Your message:</div>
                <div className="text-sm text-gray-200 mb-2">{r.text}</div>
                <div className="text-xs text-gray-400">Admin reply:</div>
                <div className="text-sm text-gray-100 mt-1">{r.reply?.text}</div>
                <div className="text-[11px] text-gray-500 mt-2">{r.reply?.displayName ?? 'Admin'} • {r.reply?.createdAt ? new Date(r.reply.createdAt.seconds * 1000).toLocaleString() : ''}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mb-4">
        <h3 className="text-lg font-semibold mb-2">Your Posts</h3>
        {posts.length === 0 ? (
          <div className="text-gray-500">You haven't posted yet!!.</div>
        ) : (
          <div className="space-y-4">
            {posts.map(p => (
              <FeedCard key={p.id} id={p.id} uid={p.uid} text={p.text} displayName={p.displayName} createdAt={p.createdAt} imageURL={p.imageURL} likes={p.likes} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
