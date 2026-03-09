import { useState, useEffect, useRef, type FormEvent } from 'react';
import { db, auth } from '../firebase'; 
import { onAuthStateChanged } from 'firebase/auth';
import { collection, query, orderBy, limit, addDoc, serverTimestamp, onSnapshot, type Timestamp, doc, deleteDoc } from 'firebase/firestore';
import { Send, User as UserIcon, Trash2 } from 'lucide-react';

type Message = {
  id: string;
  text?: string;
  uid?: string;
  photoURL?: string;
  createdAt?: Timestamp | null;
  displayName?: string; 
};

export default function ChatRoom() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [formValue, setFormValue] = useState('');
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const dummy = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!db) return;
    let unsubSnapshot: (() => void) | null = null;
    let unsubAuth: (() => void) | null = null;

    const start = () => {
      // Order by createdAt ascending (oldest at top, newest at bottom)
      const q = query(collection(db, 'messages'), orderBy('createdAt'), limit(50));
      unsubSnapshot = onSnapshot(q, (snapshot) => {
        const msgs: Message[] = snapshot.docs.map(doc => ({ 
          id: doc.id, 
          ...(doc.data() as Omit<Message, 'id'>) 
        }));
        setMessages(msgs);
        
        // Auto-scroll to bottom when new message arrives
        setTimeout(() => {
            dummy.current?.scrollIntoView({ behavior: 'smooth' });
        }, 100);
      }, (err) => {
        console.error('Chat messages listener error', err);
      });
    };

    if (auth.currentUser) {
      start();
    } else {
      unsubAuth = onAuthStateChanged(auth, (u) => {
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
  }, []);

  
  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    const unsub = onSnapshot(doc(db, 'users', uid), (snap) => {
      setIsAdmin(!!snap.data()?.isAdmin);
    }, (err) => {
      console.error('Failed to read user doc for admin check', err);
    });
    return () => unsub();
  }, []);

  const sendMessage = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    
    if (!formValue.trim()) return;

    const currentUser = auth.currentUser;
    if (!currentUser) return;

    const { uid, photoURL, displayName } = currentUser;

    try {
      await addDoc(collection(db, 'messages'), {
        text: formValue,
        createdAt: serverTimestamp(),
        uid,
        photoURL,
        displayName
      });
      setFormValue('');
      dummy.current?.scrollIntoView({ behavior: 'smooth' });
    } catch (error) {
      console.error("Error sending message:", error);
    }
  }

  const formatTime = (timestamp?: Timestamp | null) => {
    if (!timestamp) return '...';
    return timestamp.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    // BG Transparent to let parent glass effect show through
    <div className="flex flex-col h-full bg-transparent text-gray-200 relative">
      
      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar">
        {messages.map((msg) => {
          const isMe = msg.uid === auth.currentUser?.uid;

          return (
            <div key={msg.id} className={`flex items-end gap-3 ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
              
              {/* Avatar */}
              <div className="flex-shrink-0 w-8 h-8 rounded-full overflow-hidden border border-white/10 bg-black/40 flex items-center justify-center shadow-sm">
                {msg.photoURL ? (
                  <img src={msg.photoURL} alt="User" className="w-full h-full object-cover" />
                ) : (
                  <UserIcon size={14} className="text-gray-500" />
                )}
              </div>

              {/* Message Bubble */}
              <div className={`flex flex-col max-w-[75%] ${isMe ? 'items-end' : 'items-start'}`}>
                {/* Name Label (Optional) */}
                {!isMe && msg.displayName && (
                    <span className="text-[10px] text-gray-500 ml-2 mb-1 block">
                        {msg.displayName.split(' ')[0]}
                    </span>
                )}
                
                <div 
                  className={`px-4 py-2.5 rounded-2xl text-sm shadow-md break-words border ${
                    isMe 
                      ? 'bg-gradient-to-br from-orange-600 to-amber-600 text-white rounded-br-none border-orange-500/50 shadow-orange-900/20' 
                      : 'bg-[#2a2725]/80 backdrop-blur-sm text-gray-200 rounded-bl-none border-white/10'
                  }`}
                >
                  {msg.text}
                </div>
                
                {/* Timestamp & Actions */}
                <div className="flex items-center gap-2 mt-1 px-1">
                    <span className="text-[10px] text-gray-600">
                    {formatTime(msg.createdAt)}
                    </span>
                    {isAdmin && (
                    <button
                        onClick={async () => {
                        if (!confirm('Delete this message?')) return;
                        try {
                            await deleteDoc(doc(db, 'messages', msg.id));
                        } catch (err) {
                            console.error('Failed to delete message', err);
                        }
                        }}
                        title="Delete message"
                        className="text-gray-600 hover:text-red-400 transition-colors"
                    >
                        <Trash2 size={10} />
                    </button>
                    )}
                </div>
              </div>
            </div>
          );
        })}
        {/* Invisible element to auto-scroll to */}
        <span ref={dummy}></span>
      </div>

      {/* Input Area */}
      <form onSubmit={sendMessage} className="p-3 bg-white/5 border-t border-white/5 flex gap-2 backdrop-blur-sm">
        <input 
          value={formValue} 
          onChange={(e) => setFormValue(e.target.value)} 
          placeholder="Type a message..."
          className="flex-1 bg-black/20 hover:bg-black/30 text-white text-sm px-4 py-3 rounded-xl focus:outline-none focus:ring-1 focus:ring-orange-500/50 transition-all placeholder-gray-500 border border-white/5" 
        />
        <button 
          type="submit" 
          disabled={!formValue.trim()}
          className="bg-gradient-to-r from-orange-600 to-amber-600 hover:brightness-110 disabled:opacity-50 disabled:grayscale text-white w-11 h-11 rounded-xl flex items-center justify-center transition-all shadow-lg shadow-orange-900/20 border border-white/10"
        >
          <Send size={18} className="ml-0.5" />
        </button>
      </form>
    </div>
  );
}