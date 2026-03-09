import { useState } from 'react';
import { signInWithCustomToken } from 'firebase/auth';
import { auth } from '../firebase';

export default function AdminLogin() {
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signInWithToken = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithCustomToken(auth, token.trim());
    } catch (err: unknown) {
      console.error('Custom token sign-in error', err);
      const anyErr = err as any;
      const code = anyErr?.code ? `${anyErr.code}` : null;
      const message = anyErr?.message ? `${anyErr.message}` : (err instanceof Error ? err.message : String(err));
      setError(code ? `${code}: ${message}` : message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mt-6 bg-gray-800 p-4 rounded-xl border border-gray-700">
      <h3 className="text-sm font-semibold text-white mb-2">Admin Login (dev only)</h3>
      {/* <p className="text-xs text-gray-400 mb-3">Generate a custom token using the local script in <code>tools/create_custom_token.js</code> and paste it below.</p> */}

      <textarea
        value={token}
        onChange={(e) => setToken(e.target.value)}
        placeholder="Paste custom token here"
        className="w-full min-h-[80px] bg-gray-900 text-white rounded-md p-2 text-xs"
      />

      {error && <p className="text-red-400 text-xs mt-2">{error}</p>}

      <div className="flex justify-end mt-3">
        <button
          onClick={signInWithToken}
          disabled={loading || !token.trim()}
          className="bg-black hover:bg-gray-700 disabled:opacity-50 text-white font-bold py-2 px-4 rounded-lg text-sm"
        >
          {loading ? 'Signing in…' : 'Sign in as Admin'}
        </button>
      </div>

      {/* <div className="mt-3 text-xs text-gray-500">
        <div><strong>Generate token (dev):</strong></div>
        <ol className="list-decimal list-inside mt-1">
          <li>Install admin SDK: <code>npm install firebase-admin</code></li>
          <li>Place your service account JSON on disk (keep it secret).</li>
          <li>Run: <code>node tools/create_custom_token.js &lt;UID&gt; &lt;path/to/serviceAccount.json&gt;</code></li>
          <li>Copy the printed token and paste it above.</li>
        </ol>
      </div> */}
    </div>
  );
}
