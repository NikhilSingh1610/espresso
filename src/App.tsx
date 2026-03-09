import { useState, useEffect } from 'react';
import { auth, db } from './firebase';
import { onAuthStateChanged } from 'firebase/auth';
import type { User } from 'firebase/auth'; // Type-only import for TS
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import NicknameSetup from './components/NicknameSetup';
import Admin from './components/Admin';
import Loading from './components/Loading';
import { doc, getDoc } from 'firebase/firestore';

// Import the new Dashboard component
import Dashboard from './components/Dashboard';
import SignIn from './components/SignIn';

export default function App() {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, () => {
      setUser(auth.currentUser);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  function HomeRouter() {
    const [needSetup, setNeedSetup] = useState<boolean | null>(null);

    useEffect(() => {
      let mounted = true;
      (async () => {
        if (!auth.currentUser) {
          if (mounted) setNeedSetup(false);
          return;
        }
        try {
          const d = await getDoc(doc(db, 'users', auth.currentUser.uid));
          if (mounted) setNeedSetup(!(d.exists() && d.data()?.nickname));
        } catch (err) {
          console.warn('Failed to read user doc:', err);
          // If we can't read user doc due to permissions, assume setup not needed so app continues
          if (mounted) setNeedSetup(false);
        }
      })();
      return () => { mounted = false; };
    }, []);

    if (needSetup === null) return <div className="h-screen bg-gray-900 flex items-center justify-center text-white">Loading...</div>;
    if (!user) return <SignIn />;
    if (needSetup) return <NicknameSetup onDone={() => window.location.reload()} />;
    return <Dashboard />;
  }

  if (loading) return <div className="h-screen bg-gray-900 flex items-center justify-center text-white"><Loading text="Checking session…" /></div>;

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomeRouter />} />
        <Route path="/admin" element={<Admin />} />
      </Routes>
    </BrowserRouter>
  );
}
