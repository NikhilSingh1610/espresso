import { useEffect, useState } from 'react';
import { auth, db } from '../firebase';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { doc, setDoc, getDoc } from 'firebase/firestore';

type Props = {
  defaultEmail?: string;
  defaultPassword?: string;
  autoSign?: boolean; // if true, attempt sign-in automatically when defaults are applied
};

export default function EmailLogin({ defaultEmail, defaultPassword, autoSign }: Props) {
  const [email, setEmail] = useState(defaultEmail ?? '');
  const [password, setPassword] = useState(defaultPassword ?? '');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const ADMIN_EMAIL = 'admin@123.com';

  const ensureAdminDoc = async (uid: string) => {
    try {
      const uref = doc(db, 'users', uid);
      const snap = await getDoc(uref);
      if (!snap.exists()) {
        await setDoc(uref, { isAdmin: true, role: 'admin' });
      } else {
        const data = snap.data() as any;
        if (!data.isAdmin) {
          await setDoc(uref, { ...data, isAdmin: true, role: data.role ?? 'admin' });
        }
      }
    } catch (err) {
      console.error('Failed to ensure admin doc', err);
    }
  };

  // Sign-in only (no sign-up in client)
  const signIn = async (useEmail?: string, usePassword?: string) => {
    const e = useEmail ?? email;
    const p = usePassword ?? password;
    setMessage(null);
    setLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, e, p);
      setMessage('Signed in.');
      if (e.trim().toLowerCase() === ADMIN_EMAIL) {
        await ensureAdminDoc(cred.user.uid);
        setMessage('Signed in as admin.');
      }
    } catch (err: unknown) {
      console.error('Signin error', err);
      const anyErr = err as any;
      setMessage(anyErr?.message || String(err));
    } finally {
      setLoading(false);
    }
  };

  // Apply defaults when props change
  useEffect(() => {
    if (defaultEmail) setEmail(defaultEmail);
    if (defaultPassword) setPassword(defaultPassword);
  }, [defaultEmail, defaultPassword]);

  // If autoSign is requested, attempt sign-in once defaults are set
  useEffect(() => {
    if (autoSign && defaultEmail && defaultPassword) {
      const t = setTimeout(() => void signIn(defaultEmail, defaultPassword), 200);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [autoSign, defaultEmail, defaultPassword]);

  return (
    <div className="mt-6 bg-gray-800 p-4 rounded-xl border border-gray-700">
      <h3 className="text-sm font-semibold text-white mb-2">Email Sign-In</h3>
      <div className="flex flex-col gap-2">
        <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className="w-full bg-gray-900 text-white rounded-md p-2 text-sm" />
        <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" type="password" className="w-full bg-gray-900 text-white rounded-md p-2 text-sm" />
        <div className="flex gap-2 justify-end">
          <button onClick={() => void signIn()} disabled={loading || !email || !password} className="bg-black hover:bg-blue-700 disabled:opacity-50 text-white font-bold py-2 px-3 rounded text-sm">Sign in</button>
        </div>
      </div>

      {message && <p className="mt-3 text-xs text-gray-300">{message}</p>}

    </div>
  );
}
