import { useEffect, useState } from 'react';
import { collection, onSnapshot, deleteDoc, doc, updateDoc, addDoc, serverTimestamp, setDoc, type Timestamp } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { onAuthStateChanged } from 'firebase/auth';

type Message = { id: string; uid?: string; displayName?: string; text?: string; createdAt?: Timestamp | null; reply?: { text?: string; by?: string; displayName?: string; createdAt?: Timestamp | null } };
type Poll = { id: string; title?: string; options?: Array<{ text: string }>; published?: boolean; createdAt?: Timestamp | null };
type News = { id: string; title?: string; body?: string; published?: boolean; createdAt?: Timestamp | null };
type PollRequest = { id: string; topic: string; requestedBy: string; status: 'pending' | 'approved' | 'rejected'; createdAt?: Timestamp | null };

export default function Admin() {
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [adminMessages, setAdminMessages] = useState<Message[]>([]);
  const [news, setNews] = useState<News[]>([]);
  const [posts, setPosts] = useState<any[]>([]);
  const [polls, setPolls] = useState<Poll[]>([]);
  const [requests, setRequests] = useState<PollRequest[]>([]);
  const [userDocData, setUserDocData] = useState<any>(null);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  const [newPollTitle, setNewPollTitle] = useState('');
  const [newPollOptions, setNewPollOptions] = useState('');
  const [newPollPublished, setNewPollPublished] = useState(false);

  const [newNewsTitle, setNewNewsTitle] = useState('');
  const [newNewsBody, setNewNewsBody] = useState('');
  

  useEffect(() => {
    let unsubAuth: (() => void) | null = null;
    let unsubUser: (() => void) | null = null;

    let unsubMsgs: (() => void) | null = null;
    let unsubAdminMsgs: (() => void) | null = null;
    let unsubNews: (() => void) | null = null;
    let unsubPolls: (() => void) | null = null;
    let unsubPosts: (() => void) | null = null;
    let unsubReqs: (() => void) | null = null;

    const attachAdminListeners = () => {
      if (!unsubMsgs) unsubMsgs = onSnapshot(collection(db, 'messages'), (snap) => setMessages(snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Message,'id'>) }))));
      if (!unsubAdminMsgs) unsubAdminMsgs = onSnapshot(collection(db, 'adminMessages'), (snap) => setAdminMessages(snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Message,'id'>) }))));
      if (!unsubNews) unsubNews = onSnapshot(collection(db, 'news'), (snap) => setNews(snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<News,'id'>) }))));
      if (!unsubPolls) unsubPolls = onSnapshot(collection(db, 'polls'), (snap) => setPolls(snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Poll,'id'>) }))));
      if (!unsubPosts) unsubPosts = onSnapshot(collection(db, 'posts'), (snap) => setPosts(snap.docs.map(d => ({ id: d.id, ...(d.data() as any) }))));
      if (!unsubReqs) unsubReqs = onSnapshot(collection(db, 'poll_requests'), (snap) => setRequests(snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<PollRequest,'id'>) }))));
    };

    const detachAdminListeners = () => {
      if (unsubMsgs) { try { unsubMsgs(); } catch (e) {} unsubMsgs = null; }
      if (unsubAdminMsgs) { try { unsubAdminMsgs(); } catch (e) {} unsubAdminMsgs = null; }
      if (unsubNews) { try { unsubNews(); } catch (e) {} unsubNews = null; }
      if (unsubPolls) { try { unsubPolls(); } catch (e) {} unsubPolls = null; }
      if (unsubPosts) { try { unsubPosts(); } catch (e) {} unsubPosts = null; }
      if (unsubReqs) { try { unsubReqs(); } catch (e) {} unsubReqs = null; }
    };

    unsubAuth = onAuthStateChanged(auth, (user: any) => {
      if (unsubUser) { try { unsubUser(); } catch (e) {} unsubUser = null; }
      if (!user) {
        setIsAdmin(false);
        detachAdminListeners();
        return;
      }
      const uid = user.uid;
      unsubUser = onSnapshot(doc(db, 'users', uid), (snap) => {
        const data = snap.data();
        const admin = data?.role === 'admin' || !!data?.isAdmin;
        setIsAdmin(admin);
        setUserDocData(data ?? null);
        if (admin) {
          attachAdminListeners();
        } else {
          detachAdminListeners();
        }
      }, (err) => {
        console.error('Failed reading user doc', err);
        setIsAdmin(false);
        detachAdminListeners();
      });
    });

    return () => {
      detachAdminListeners();
      if (unsubUser) try { unsubUser(); } catch (e) {}
      if (unsubAuth) try { unsubAuth(); } catch (e) {}
    };
  }, []);

  const delMessage = async (id: string) => {
    if(!window.confirm("Delete this message?")) return;
    await deleteDoc(doc(db, 'messages', id));
  };

  const delPoll = async (id: string) => {
    if(!window.confirm("Delete this poll?")) return;
    await deleteDoc(doc(db, 'polls', id));
  };

  const delPost = async (id: string) => {
    if(!window.confirm("Delete this post?")) return;
    try {
      await deleteDoc(doc(db, 'posts', id));
    } catch (err) {
      console.error('delPost failed', err);
      alert('Failed to delete post. See console.');
    }
  };

  const togglePinPost = async (id: string, current: boolean | undefined) => {
    try {
      await updateDoc(doc(db, 'posts', id), { pinned: !current });
    } catch (err) {
      console.error('togglePinPost failed', err);
      alert('Failed to change pin. See console.');
    }
  };

  const createPoll = async () => {
    if (!newPollTitle.trim()) return;
    try {
      const opts = newPollOptions.split(',').map(s => s.trim()).filter(Boolean).map(text => ({ text, votes: 0 }));
      await addDoc(collection(db, 'polls'), { title: newPollTitle.trim(), options: opts, published: !!newPollPublished, createdAt: serverTimestamp(), totalVotes: 0 });
      setNewPollTitle(''); setNewPollOptions('');
    } catch (err) {
      console.error('createPoll failed', err);
      alert('Failed to create poll. See console for details.');
    }
  };

  // Helper to approve a request
  const approveRequest = (req: PollRequest) => {
    setNewPollTitle(req.topic);
    setNewPollOptions("Yes, No"); // Default options
    // Optionally delete the request after approving
    deleteDoc(doc(db, 'poll_requests', req.id));
  };

  const createNews = async () => {
    if (!newNewsTitle.trim()) return;
    try {
      await addDoc(collection(db, 'news'), { title: newNewsTitle.trim(), body: newNewsBody.trim(), published: true, createdAt: serverTimestamp() });
      setNewNewsTitle(''); setNewNewsBody('');
    } catch (err) {
      console.error('createNews failed', err);
      alert('Failed to create news. See console for details.');
    }
  };

  // Dev helper
  const makeMeAdmin = async () => {
    const user = auth.currentUser;
    if (!user) return alert('Sign in first');
    try {
      // 
      await setDoc(doc(db, 'users', user.uid), { role: 'admin', isAdmin: true }, { merge: true });
      alert('You are now an admin (users/{uid}.role set to "admin")');
    } catch (err) {
      console.error('makeMeAdmin failed', err);
      alert('Failed to make admin. See console for details.');
    }
  };


  if (isAdmin === null) return <div className="p-6 text-gray-400">Checking admin permissions...</div>;
  if (!isAdmin) return <div className="p-6 text-red-400"> Access denied — admin only.</div>;

  return (
    <div className="p-6 space-y-8 bg-gray-900 min-h-full text-white overflow-y-auto">
      <div className="flex justify-between items-center border-b border-gray-700 pb-4">
        <h1 className="text-3xl font-bold bg-gradient-to-r from-red-500 to-orange-500 bg-clip-text text-transparent">Admin Panel</h1>
        <div className="flex items-center gap-3">
          <span className="px-3 py-1 bg-red-900/50 text-red-200 rounded-full text-xs font-mono">SUPERUSER</span>
          {typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') && (
            <button onClick={makeMeAdmin} className="text-xs px-3 py-1 bg-yellow-700 hover:bg-yellow-600 rounded text-black font-bold">Make me admin</button>
          )}
        </div>
      </div>

      {/* Admin: Exclusive member management */}
      <section className="bg-gray-800/50 p-6 rounded-xl border border-gray-700">
        <h2 className="font-bold text-xl mb-4 text-yellow-400">🔑 Exclusive Member Management</h2>
        <div className="flex gap-2 items-center">
          <input placeholder="User UID" id="exclusive-uid" className="p-2 bg-gray-900 border border-gray-700 rounded w-64 text-sm" onChange={(e) => (document.getElementById('exclusive-uid') as HTMLInputElement).value = e.target.value} />
          <button onClick={async () => {
            const uid = (document.getElementById('exclusive-uid') as HTMLInputElement).value.trim();
            if (!uid) return alert('Enter a UID');
            try {
              await setDoc(doc(db, 'users', uid), { exclusive: true }, { merge: true });
              alert('Exclusive flag set for ' + uid);
            } catch (err) { console.error(err); alert('Failed to set exclusive'); }
          }} className="px-3 py-1 bg-yellow-500 text-black rounded">Grant Exclusive</button>
          <button onClick={async () => {
            const uid = (document.getElementById('exclusive-uid') as HTMLInputElement).value.trim();
            if (!uid) return alert('Enter a UID');
            try {
              await updateDoc(doc(db, 'users', uid), { exclusive: false });
              alert('Exclusive flag removed for ' + uid);
            } catch (err) { console.error(err); alert('Failed to remove exclusive'); }
          }} className="px-3 py-1 bg-gray-700 rounded">Revoke Exclusive</button>
        </div>
        <div className="text-xs text-gray-400 mt-2">Exclusive members can set special animated avatars (admin-only GIFs).</div>
      </section>

      {/* Debug: show current auth UID and users/{uid} doc for troubleshooting permissions */}
      <div className="bg-gray-800/40 p-3 rounded border border-gray-700 text-sm">
        <div className="text-xs text-gray-400">Debug Info</div>
        <div className="mt-2 flex gap-4 items-center">
          <div className="text-gray-200">UID:</div>
          <div className="font-mono text-sm text-green-300">{auth.currentUser?.uid ?? '(not signed in)'}</div>
          <div className="text-gray-200">isAdmin flag:</div>
          <div className="font-mono text-sm text-yellow-300">{String(userDocData?.isAdmin ?? false)}</div>
          <div className="text-gray-200">role:</div>
          <div className="font-mono text-sm text-yellow-300">{String(userDocData?.role ?? '')}</div>
        </div>
      </div>

      {/* 2. POSTS MANAGEMENT */}
      <section className="bg-gray-800/50 p-6 rounded-xl border border-gray-700">
        <h2 className="font-bold text-xl mb-4 text-cyan-400"> Manage Posts</h2>
        {posts.length === 0 ? (
          <p className="text-gray-500 italic">No posts available.</p>
        ) : (
          <div className="space-y-3">
            {posts.map(p => (
              <div key={p.id} className="bg-gray-900 p-3 rounded-lg flex justify-between items-center border border-gray-700">
                <div className="max-w-[60%]">
                  <div className="font-semibold text-gray-200 truncate">{p.displayName ?? p.uid ?? 'Unknown'}</div>
                  <div className="text-xs text-gray-400 truncate">{p.text ?? ''}</div>
                  <div className="text-[10px] text-gray-500 mt-1">{p.createdAt ? (new Date((p.createdAt.seconds || 0) * 1000)).toLocaleString() : ''}</div>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => togglePinPost(p.id, p.pinned)} className={`text-xs px-2 py-1 rounded ${p.pinned ? 'bg-yellow-600 text-black' : 'bg-gray-700 text-gray-200'}`}>
                    {p.pinned ? 'Unpin' : 'Pin'}
                  </button>
                  <button onClick={() => delPost(p.id)} className="text-xs px-2 py-1 rounded bg-red-700">Delete</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 1. POLL REQUESTS SECTION */}
      <section className="bg-gray-800/50 p-6 rounded-xl border border-gray-700">
        <h2 className="font-bold text-xl mb-4 text-blue-400"> User Poll Requests</h2>
        {requests.length === 0 ? (
            <p className="text-gray-500 italic">No pending requests.</p>
        ) : (
            <div className="space-y-3">
                {requests.map(req => (
                    <div key={req.id} className="bg-gray-900 p-3 rounded-lg flex justify-between items-center border border-gray-700">
                        <div>
                            <p className="font-semibold">{req.topic}</p>
                            <p className="text-xs text-gray-400">Requested by: {req.requestedBy}</p>
                        </div>
                        <div className="flex gap-2">
                            <button onClick={() => approveRequest(req)} className="bg-blue-600 hover:bg-blue-500 text-xs px-3 py-1 rounded">
                                Load to Draft
                            </button>
                            <button onClick={() => deleteDoc(doc(db, 'poll_requests', req.id))} className="text-red-400 hover:text-red-300 text-xs px-3 py-1">
                                Reject
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        )}
      </section>

      {/* 2. CREATE POLL SECTION */}
      <section className="bg-gray-800/50 p-6 rounded-xl border border-gray-700">
        <h2 className="font-bold text-xl mb-4 text-green-400"> Create / Manage Polls</h2>
        
        <div className="bg-gray-900 p-4 rounded-lg space-y-3 border border-gray-700 mb-6">
          <div className="space-y-1">
            <label className="text-xs text-gray-400 uppercase font-bold">Poll Question</label>
            <input value={newPollTitle} onChange={(e) => setNewPollTitle(e.target.value)} placeholder="e.g., What game should we play?" className="w-full p-3 bg-gray-800 border border-gray-600 rounded focus:border-green-500 focus:outline-none transition-colors" />
          </div>
          
          <div className="space-y-1">
            <label className="text-xs text-gray-400 uppercase font-bold">Options (Comma separated)</label>
            <input value={newPollOptions} onChange={(e) => setNewPollOptions(e.target.value)} placeholder="e.g., Minecraft, Valorant, Chess" className="w-full p-3 bg-gray-800 border border-gray-600 rounded focus:border-green-500 focus:outline-none transition-colors" />
          </div>
          
          <div className="flex items-center justify-between pt-2">
            <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer select-none">
                <input type="checkbox" className="w-4 h-4 rounded bg-gray-700 border-gray-500 text-green-500 focus:ring-green-500" checked={newPollPublished} onChange={(e) => setNewPollPublished(e.target.checked)} /> 
                Publish Immediately
            </label>
            <button onClick={createPoll} className="bg-green-600 hover:bg-green-500 px-6 py-2 rounded-lg font-bold transition-all shadow-lg shadow-green-900/20">
                Create Poll
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-bold text-gray-500 uppercase">Active Polls ({polls.length})</h3>
          {polls.map(p => (
            <div key={p.id} className="p-3 bg-gray-900 rounded border border-gray-700 flex justify-between items-center">
              <div>
                <strong className="text-gray-200">{p.title}</strong>
                <div className="text-xs text-gray-500 mt-1">
                    {(p.options ?? []).map((o) => o.text).join(', ')}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button onClick={() => updateDoc(doc(db, 'polls', p.id), { published: !(p.published ?? false) })} 
                    className={`text-xs font-bold px-2 py-1 rounded border ${p.published ? 'border-yellow-600 text-yellow-500' : 'border-gray-600 text-gray-500'}`}>
                    {p.published ? 'LIVE' : 'DRAFT'}
                </button>
                <button onClick={() => delPoll(p.id)} className="text-red-400 hover:text-red-300 p-1">Delete</button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. NEWS SECTION */}
      <section className="bg-gray-800/50 p-6 rounded-xl border border-gray-700">
        <h2 className="font-bold text-xl mb-4 text-purple-400"> News & Announcements</h2>
        {/* ... (Existing news UI logic preserved but styled better) ... */}
        <div className="bg-gray-900 p-4 rounded-lg mb-4 border border-gray-700">
          <input value={newNewsTitle} onChange={(e) => setNewNewsTitle(e.target.value)} placeholder="Headline" className="w-full p-2 bg-gray-800 border border-gray-600 rounded mb-2 text-sm" />
          <textarea value={newNewsBody} onChange={(e) => setNewNewsBody(e.target.value)} placeholder="Body text..." className="w-full p-2 bg-gray-800 border border-gray-600 rounded mb-2 text-sm h-20" />
          <button onClick={createNews} className="bg-purple-600 hover:bg-purple-500 text-white px-4 py-2 rounded text-sm font-bold">Post News</button>
        </div>
        
        <div className="space-y-2">
            {news.map(n => (
                <div key={n.id} className="p-3 bg-gray-900 rounded border border-gray-700 flex justify-between items-start">
                    <div>
                        <div className="font-bold text-sm">{n.title}</div>
                        <div className="text-xs text-gray-400 line-clamp-1">{n.body}</div>
                        <div className="text-xs text-gray-500 mt-1">{n.published ? <span className="text-green-400">Published</span> : <span className="text-yellow-400">Draft</span>}</div>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <div className="flex gap-2">
                        <button onClick={() => updateDoc(doc(db, 'news', n.id), { published: !(n.published ?? false) })} className={`text-xs font-bold px-2 py-1 rounded border ${n.published ? 'border-yellow-600 text-yellow-500' : 'border-gray-600 text-gray-500'}`}>
                          {n.published ? 'Unpublish' : 'Publish'}
                        </button>
                        <button onClick={() => deleteDoc(doc(db, 'news', n.id))} className="text-red-400 text-xs">Delete</button>
                      </div>
                      <div className="text-[10px] text-gray-400">{n.createdAt ? (new Date(n.createdAt.seconds * 1000)).toLocaleString() : ''}</div>
                    </div>
                </div>
            ))}
        </div>
      </section>
      
      {/* 4. CHAT MODERATION */}
        {/* 4. MESSAGES SENT TO ADMINS */}
        <section className="bg-gray-800/50 p-6 rounded-xl border border-gray-700">
         <h2 className="font-bold text-xl mb-4 text-indigo-400"> Messages Sent To Admin</h2>
         <div className="h-40 overflow-y-auto space-y-2 pr-2 custom-scrollbar">
            {adminMessages.length === 0 ? (
              <div className="text-gray-500 italic">No messages from users.</div>
            ) : adminMessages.map(m => (
                <div key={m.id} className="flex flex-col gap-2 p-3 bg-gray-900 rounded border border-gray-700">
                    <div className="flex items-start justify-between">
                      <div className="text-sm text-gray-300">
                        <div className="font-semibold">{m.displayName ?? m.uid}</div>
                        <div className="text-xs text-gray-500">{m.uid ? m.uid.slice(0,6) + '...' : ''}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button onClick={() => updateDoc(doc(db, 'adminMessages', m.id), { read: true })} className="text-xs px-2 py-1 bg-green-700 rounded">Mark read</button>
                        <button onClick={() => { setReplyingTo(m.id); setReplyText(m.reply?.text ?? ''); }} className="text-xs px-2 py-1 bg-blue-700 rounded">Reply</button>
                        <button onClick={() => deleteDoc(doc(db, 'adminMessages', m.id))} className="text-xs px-2 py-1 bg-red-700 rounded">Delete</button>
                      </div>
                    </div>
                    <div className="text-sm text-gray-300">{m.text}</div>

                    {/* Existing reply display */}
                    {m.reply && (
                      <div className="mt-2 p-2 bg-gray-800 rounded border border-gray-700">
                        <div className="text-xs text-gray-400">Reply by {m.reply.displayName ?? m.reply.by}</div>
                        <div className="text-sm text-gray-200 mt-1">{m.reply.text}</div>
                      </div>
                    )}

                    {/* Reply input shown when admin clicks Reply */}
                    {replyingTo === m.id && (
                      <div className="mt-2 flex flex-col gap-2">
                        <textarea value={replyText} onChange={(e) => setReplyText(e.target.value)} rows={3} className="w-full p-2 bg-gray-800 border border-gray-700 rounded text-sm text-gray-200" />
                        <div className="flex gap-2">
                          <button onClick={async () => {
                            if (!replyText.trim()) return;
                            try {
                              await updateDoc(doc(db, 'adminMessages', m.id), {
                                reply: {
                                  text: replyText.trim(),
                                  by: auth.currentUser?.uid || null,
                                  displayName: auth.currentUser?.displayName || null,
                                  createdAt: serverTimestamp()
                                },
                                read: true
                              });
                              setReplyingTo(null);
                              setReplyText('');
                            } catch (err) {
                              console.error('Failed to send reply', err);
                              alert('Failed to send reply. See console.');
                            }
                          }} className="px-3 py-1 bg-green-600 rounded text-sm">Send Reply</button>
                          <button onClick={() => { setReplyingTo(null); setReplyText(''); }} className="px-3 py-1 bg-gray-700 rounded text-sm">Cancel</button>
                        </div>
                      </div>
                    )}
                </div>
            ))}
         </div>
        </section>

        {/* 5. CHAT MODERATION */}
        <section className="bg-gray-800/50 p-6 rounded-xl border border-gray-700">
         <h2 className="font-bold text-xl mb-4 text-gray-400">🛡️ Chat Moderation</h2>
         <div className="h-48 overflow-y-auto space-y-1 pr-2 custom-scrollbar">
          {messages.map(m => (
            <div key={m.id} className="flex justify-between items-center text-sm p-2 hover:bg-gray-900 rounded group">
              <span className="text-gray-300 truncate max-w-[80%]">
                <span className="text-gray-500 font-mono text-xs mr-2">{m.uid?.slice(0,4)}..</span>
                {m.text}
              </span>
              <button onClick={() => delMessage(m.id)} className="text-red-500 opacity-0 group-hover:opacity-100 transition-opacity text-xs font-bold border border-red-900 bg-red-900/20 px-2 py-1 rounded">
                NUKE
              </button>
            </div>
          ))}
         </div>
        </section>

    </div>
  );
}