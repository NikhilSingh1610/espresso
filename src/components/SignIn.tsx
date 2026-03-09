import { useState } from 'react';
import { signInAnonymously } from 'firebase/auth';
import { auth } from '../firebase';
import EmailLogin from './EmailLogin';

export default function SignIn() {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  // No dev admin login UI shown by default

  // Anonymous sign-in (since Google sign-in isn't enabled in your project)
  const signInAnonym = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInAnonymously(auth);
    } catch (err: unknown) {
      console.error('Anonymous sign-in error', err);
      // Show Firebase error code when available for easier debugging
      const anyErr = err as any;
      const code = anyErr?.code ? `${anyErr.code}` : null;
      const message = anyErr?.message ? `${anyErr.message}` : (err instanceof Error ? err.message : String(err));
      setError(code ? `${code}: ${message}` : (message || 'Anonymous sign-in failed.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center h-screen bg-gray-900 text-white p-4">
      <h1 className="text-3xl font-bold mb-6">Espresso</h1>

      <div className="w-full max-w-md">
        <button 
          onClick={signInAnonym}
          disabled={loading}
          className="w-full bg-black hover:bg-gray-700 disabled:opacity-50 text-white font-bold py-3 px-6 rounded-lg transition-all"
        >
          {loading ? 'Signing in…' : 'Continue as Guest'}
        </button>

        <div className="flex items-center justify-between mt-3">
          <p className="text-sm text-gray-400">Note: Sign out will erase your data.</p>
          <button onClick={() => setShowAdmin(!showAdmin)} className="text-xs text-orange-400 hover:underline">Admin login</button>
        </div>

        {error && <p className="mt-4 text-red-400 text-sm">{error}</p>}

        {showAdmin && (
          <div className="mt-4">
            <EmailLogin />
          </div>
        )}
      </div>
    </div>
  );
}