import { motion, AnimatePresence } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import Loading from './Loading';
import { auth, db } from '../firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { 
  doc, getDoc, updateDoc, arrayUnion, arrayRemove,
  collection, addDoc, onSnapshot, query, orderBy,
  serverTimestamp
} from 'firebase/firestore';
import { Heart, MessageCircle, Share2, MoreHorizontal, User, ShieldCheck, Send, CornerDownRight } from 'lucide-react';


// Time helper
function getRelativeTime(date: any) {
  if (!date) return '';
  const d = date?.toDate ? date.toDate() : new Date(date);
  const now = new Date();
  const diff = Math.floor((now.getTime() - d.getTime()) / 1000);

  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 2592000) return `${Math.floor(diff / 86400)}d ago`;
  return d.toLocaleDateString();
}


type Props = {
  id: string;
  uid?: string | null;
  text?: string;
  displayName?: string | null;  
  photoURL?: string | null;
  createdAt?: any;
  imageURL?: string | null;
  likes?: string[];
};


export default function FeedCard({ id, uid, text, displayName, photoURL, createdAt, imageURL, likes = [] }: Props) {

  const currentUser = auth.currentUser;

  const [avatarUrl, setAvatarUrl] = useState(photoURL ?? null);
  const [isAuthorAdmin, setIsAuthorAdmin] = useState(false);
  const [isLiked, setIsLiked] = useState(likes.includes(currentUser?.uid || ''));
  const [likeCount, setLikeCount] = useState(likes.length);
  
  



  useEffect(() => {
    if (!uid) return;

    let mounted = true;

    (async () => {
      try {
        const snap = await getDoc(doc(db, "users", uid));
        if (!mounted) return;

        const data = snap.data();
        if (data?.role === "admin" || data?.isAdmin === true) {
          setIsAuthorAdmin(true);
        }
      } catch (_) {}
    })();

    return () => { mounted = false; };
  }, [uid]);


  
  useEffect(() => {
    if (avatarUrl || !uid) return;

    let mounted = true;

    (async () => {
      try {
        const snap = await getDoc(doc(db, "users", uid));
        if (!mounted) return;
        const data = snap.data();

        const photo = data?.avatar?.url || data?.photoURL || null;
        if (photo) setAvatarUrl(photo);

      } catch (_) {}
    })();

    return () => { mounted = false; };
  }, [avatarUrl, uid]);


  // 🔥 CHECK delete permissions (owner or admin)
  useEffect(() => {
    const current = auth.currentUser?.uid;
    if (!current) return;

    if (current === uid) {
      return;
    }

    let mounted = true;

    (async () => {
      try {
        const snap = await getDoc(doc(db, "users", current));
        if (!mounted) return;

        const data = snap.data();
        if (data?.role === "admin" || data?.isAdmin === true) {
        
        }
      } catch (_) {}
    })();

    return () => { mounted = false; };
  }, [uid]);


 
  const toggleLike = async () => {
    if (!auth.currentUser) return;

    const newState = !isLiked;
    setIsLiked(newState);
    setLikeCount(prev => newState ? prev + 1 : prev - 1);

    try {
      const postRef = doc(db, "posts", id);
      if (newState) await updateDoc(postRef, { likes: arrayUnion(auth.currentUser.uid) });
      else await updateDoc(postRef, { likes: arrayRemove(auth.currentUser.uid) });

    } catch (err) {
      console.error("Failed to like:", err);
    }
  };


  // ------------------ REPLIES -----------------------
  const [replies, setReplies] = useState<any[]>([]);
  const [showReplies, setShowReplies] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [loadingReplies, setLoadingReplies] = useState(true);
  const replyInputRef = useRef<HTMLInputElement>(null);


  // Load Replies Listener
  useEffect(() => {
    if (!id) return;

    let unsubSnap: any = null;

    const start = () => {
      const q = query(collection(db, "posts", id, "replies"), orderBy("createdAt", "asc"));
      unsubSnap = onSnapshot(q, (snap) => {
        setReplies(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        setLoadingReplies(false);
      });
    };

    if (auth.currentUser) start();
    else {
      const unsub = onAuthStateChanged(auth, (u) => {
        if (u) {
          start();
          unsub();
        }
      });
    }

    return () => unsubSnap && unsubSnap();
  }, [id]);


  useEffect(() => {
    if (showReplies) {
      setTimeout(() => replyInputRef.current?.focus(), 80);
    }
  }, [showReplies]);


  const postReply = async () => {
    const user = auth.currentUser;
    if (!user) return;

    const text = replyText.trim();
    if (!text) return;

    try {
      await addDoc(collection(db, "posts", id, "replies"), {
        uid: user.uid,
        displayName: user.displayName || "Anonymous",
        text,
        createdAt: serverTimestamp(),
      });

      setReplyText('');
    } catch (err) {
      console.error("Reply error:", err);
    }
  };

  const timeAgo = getRelativeTime(createdAt);


  // ------------------ UI -----------------------
  const containerStyles = isAuthorAdmin
      ? "bg-[#1c1917]/80 border border-orange-500/50 shadow-orange-500/20 shadow-xl"
      : "bg-[#1c1917]/600 border border-white/10";


  return (
    <motion.article 
      initial={{ opacity: 0, y: 10 }} 
      animate={{ opacity: 1, y: 0 }} 
      className={`${containerStyles} rounded-3xl p-6`}
    >

      {/* HEADER */}
      <div className="flex justify-between items-start mb-4">
        
        <div className="flex gap-3">
          <div className="relative">
            <div className="w-11 h-11 rounded-full overflow-hidden bg-black border border-white/10">
              {avatarUrl ? (
                <img src={avatarUrl} className="w-full h-full object-cover" />
              ) : (
                <User className="text-gray-400 m-auto" />
              )}
            </div>

            {isAuthorAdmin && (
              <div className="absolute -bottom-1 -right-1 bg-orange-500 rounded-full p-1 text-white border border-black">
                <ShieldCheck size={10} />
              </div>
            )}
          </div>

          <div>
            <h4 className={isAuthorAdmin ? "text-orange-300 font-bold" : "text-gray-200 font-semibold"}>
              {displayName || "Anonymous"}
            </h4>
            <p className="text-xs text-gray-500">{timeAgo}</p>
          </div>
        </div>

        <MoreHorizontal size={20} className="text-gray-400" />
      </div>


      {/* CONTENT */}
      {text && (
        <p className="text-gray-300 leading-relaxed mb-4">{text}</p>
      )}

      {imageURL && (
        <div className="w-36 h-36 overflow-hidden rounded-xl border border-white/5 mb-4">
          <img src={imageURL} className="w-full h-full object-cover" />
        </div>
      )}


      {/* ACTIONS */}
      <div className="flex gap-6 items-center border-t border-white/5 pt-4">
        
        <button 
          onClick={toggleLike}
          className={`flex items-center gap-2 ${isLiked ? "text-red-500" : "text-gray-500"}`}
        >
          <Heart size={20} fill={isLiked ? "currentColor" : "none"} />
          {likeCount > 0 && <span>{likeCount}</span>}
        </button>

        <button 
          onClick={() => setShowReplies(s => !s)}
          className="flex items-center gap-2 text-gray-500"
        >
          <MessageCircle size={20} />
          {replies.length || "Reply"}
        </button>

        <Share2 size={18} className="text-gray-500 ml-auto" />
      </div>


      {/* REPLIES */}
      <AnimatePresence>
        {showReplies && (
          <motion.div 
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            className="mt-4"
          >
            
            {loadingReplies ? (
              <Loading variant="skeleton" lines={3} />
            ) : replies.map(r => (
              <div key={r.id} className="flex gap-3 bg-black/20 border border-white/5 p-3 rounded-xl mb-2">
                <CornerDownRight size={14} className="text-gray-600 mt-1" />

                <div>
                  <p className="text-sm text-gray-300 font-bold">{r.displayName}</p>
                  <p className="text-xs text-gray-500">{getRelativeTime(r.createdAt)}</p>
                  <p className="text-gray-400 mt-1">{r.text}</p>
                </div>
              </div>
            ))}

            {/* INPUT */}
            <div className="flex gap-2 mt-3">
              <input 
                ref={replyInputRef}
                value={replyText}
                onChange={e => setReplyText(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && postReply()}
                placeholder="Write a reply…"
                className="flex-1 bg-black/30 border border-white/10 rounded-xl px-4 py-2 text-gray-200"
              />

              <button 
                onClick={postReply}
                className="bg-orange-600 p-2 rounded-xl text-white"
              >
                <Send size={18} />
              </button>
            </div>

          </motion.div>
        )}
      </AnimatePresence>

    </motion.article>
  );
}
