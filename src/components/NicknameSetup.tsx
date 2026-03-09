import { useState, useEffect, useRef } from 'react';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { updateProfile } from 'firebase/auth';
import { db, auth } from '../firebase';
import { setNicknameUnique } from '../lib/nickname';

export default function NicknameSetup({ onDone }: { onDone: () => void }) {
  const [nick, setNick] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [exists, setExists] = useState(false);
  const checkRef = useRef<number | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [selectedAvatar, setSelectedAvatar] = useState<string | null>(null);

  useEffect(() => {
    // Pre-fill with existing displayName if available
    const u = auth.currentUser;
    if (u?.displayName) setNick(u.displayName);
  }, []);

  // Check whether current user is admin (if user doc exists)
  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    (async () => {
      try {
        const uref = doc(db, 'users', uid);
        const snap = await getDoc(uref);
        if (snap.exists()) {
          const data = snap.data() as any;
          if (data.role === 'admin' || data.isAdmin === true) setIsAdmin(true);
        }
      } catch (err) {
        // ignore
      }
    })();
  }, []);

  const AVATARS = [
    'sticker-1','sticker-2','sticker-3','sticker-4','sticker-5',
    'sticker-6','sticker-7','sticker-8','sticker-9','sticker-10'
  ];
  const ADMIN_GIF_URL = 'https://media2.giphy.com/media/v1.Y2lkPTc5MGI3NjExdjE4NnRjNzQ3MHE5NHQ1N3ZnbWk3ZmVuNnY4azUxcjdpd3NkZzNnNCZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/gXXFrjHFJIMoqKr8UT/giphy.gif';
  
  // live uniqueness check (debounced) using `nicknames/{key}` doc for fast existence checks
  useEffect(() => {
    setExists(false);
    if (checkRef.current) {
      clearTimeout(checkRef.current);
      checkRef.current = null;
    }
    const key = nick.trim().toLowerCase();
    if (!key) return;
    setChecking(true);
    // debounce 400ms
    checkRef.current = window.setTimeout(async () => {
      try {
        const nref = doc(db, 'nicknames', key);
        const snap = await getDoc(nref);
        setExists(snap.exists());
      } catch (err) {
        console.error('Nickname check failed', err);
      } finally {
        setChecking(false);
      }
    }, 400);

      return () => {
        if (checkRef.current) clearTimeout(checkRef.current);
      };
  }, [nick]);

  const checkAndSave = async (e?: Event) => {
    e?.preventDefault?.();
    setError(null);
    if (!nick.trim()) {
      setError('Please enter a nickname');
      return;
    }
    setLoading(true);

    try {
      const cleanNick = nick.trim();
      const nicknameDocId = cleanNick.toLowerCase(); // FIX 1: Generate the lowercase ID
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error('No authenticated user');

      // 1. Reserve the nickname in the 'nicknames' collection
      // Ensure we are reserving the lowercase version to match the existence check
      // and prevent collisions with "ghost" mixed-case documents.
      await setNicknameUnique(nicknameDocId);

      // 2. Prepare Avatar Data
      let avatarData = null;
      let photoURL = '';

      if (selectedAvatar) {
        if (selectedAvatar === 'admin-animated') {
          photoURL = 'https://ohiofi.com/assets/nyan.gif';
        } else {
          photoURL = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(selectedAvatar)}`;
        }
        avatarData = { id: selectedAvatar, url: photoURL };
      }

      // 3. Update User Profile
      // FIX 2: We must send 'nicknameDocId' (lowercase) as the key.
      // If we send "CoolGuy", the rule looks for "nicknames/CoolGuy" (doesn't exist)
      // instead of "nicknames/coolguy" (which we just created).
      await setDoc(doc(db, 'users', uid), { 
        nicknameKey: nicknameDocId, 
        ...(avatarData && { avatar: avatarData }) 
      }, { merge: true });

      // 4. Update Auth Profile (Visuals)
      try {
        await updateProfile(auth.currentUser!, { 
          displayName: cleanNick, // We can keep the visual casing here!
          ...(photoURL && { photoURL: photoURL })
        });
      } catch (e) {
        console.warn("Auth profile update failed (non-critical)", e);
      }

      onDone();
    } catch (err: unknown) {
        console.error('Nickname save error', err);
        const anyErr = err as any;
        const msg = anyErr?.message ? anyErr.message : (err instanceof Error ? err.message : String(err));
        const code = anyErr?.code ? anyErr.code : null;
        // Friendly error message for permission issues, also show code when available
        if ((msg && msg.toLowerCase().includes('permission-denied')) || (code === 'permission-denied')) {
          setError(code ? `Permission denied (${code}). Unable to verify nickname ownership.` : 'Permission denied: Unable to verify nickname ownership.');
        } else if (msg && msg.includes('Nickname already')) {
          setError('Nickname already taken — try another');
        } else {
          setError(code ? `${code}: ${msg}` : msg);
        }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-screen flex items-center justify-center bg-gray-900 text-white">
      <form onSubmit={(e) => { e.preventDefault(); void checkAndSave(e.nativeEvent); }} className="bg-gray-800 p-6 rounded-lg w-full max-w-md">
        <h2 className="text-xl font-bold mb-4">Choose a nickname</h2>
        <p className="text-sm text-gray-400 mb-4">This will be shown to others — it must be unique.</p>
        <input value={nick} onChange={(e) => setNick(e.target.value)} className="w-full p-2 rounded bg-gray-700 mb-3" placeholder="Enter nickname" />
        <div className="mb-3">
          <div className="text-sm text-gray-400 mb-2">Choose an avatar</div>
          <div className="grid grid-cols-5 gap-2">
            {AVATARS.map(a => {
              const url = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(a)}`;
              return (
                <button key={a} type="button" onClick={() => setSelectedAvatar(a)} className={`rounded p-1 border ${selectedAvatar === a ? 'ring-2 ring-orange-400' : 'border-transparent'}`}>
                  <img src={url} alt={a} className="w-12 h-12 object-cover rounded" />
                </button>
              );
            })}
            {isAdmin && (
              <button type="button" onClick={() => setSelectedAvatar('admin-animated')} className={`rounded p-1 border ${selectedAvatar === 'admin-animated' ? 'ring-2 ring-orange-400' : 'border-transparent'}`}>
                <img src={ADMIN_GIF_URL} alt="admin-gif" className="w-12 h-12 object-cover rounded" />
              </button>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => void checkAndSave()} disabled={loading || checking || exists} className="bg-blue-600 px-4 py-2 rounded">{loading ? 'Saving…' : 'Save'}</button>
        </div>
        <div className="mt-2">
          {checking && <p className="text-sm text-gray-400">Checking availability…</p>}
          {!checking && exists && <p className="text-sm text-red-400">Nickname already exists — try another</p>}
          {!checking && !exists && nick.trim() && <p className="text-sm text-green-400">Nickname available</p>}
        </div>
        {error && <p className="mt-3 text-red-400">{error}</p>}
      </form>
    </div>
  );
}