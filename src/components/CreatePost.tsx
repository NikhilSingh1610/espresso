import { useState, type FormEvent, type ChangeEvent } from 'react';
import { db, auth, storage } from '../firebase';
import { collection, addDoc, serverTimestamp, doc, getDoc } from 'firebase/firestore';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import { Image as ImageIcon, X } from 'lucide-react';

export default function CreatePost() {
  const [text, setText] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setImageFile(e.target.files[0]);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    
    if (!text.trim() && !imageFile) return;

    const user = auth.currentUser;
    if (!user) return alert('You must be signed in to post.');

    setLoading(true);
    try {
      let imageURL = null;
      let imagePath = null;

      // 1. Upload Image
      if (imageFile) {
        const path = `posts/${user.uid}/${Date.now()}_${imageFile.name}`;
        const sr = storageRef(storage, path);
        
        await uploadBytes(sr, imageFile);
        imagePath = path;
        imageURL = await getDownloadURL(sr);
      }

      // Get fallback avatar from Firestore if needed
      let postPhotoURL = user.photoURL || null;
      try {
        if (!postPhotoURL) {
          const uref = doc(db, 'users', user.uid);
          const usnap = await getDoc(uref);
          if (usnap.exists()) {
            const udata = usnap.data() as any;
            postPhotoURL = udata?.avatar?.url ?? null;
          }
        }
      } catch (e) {}

      // 🔥 FINAL PAYLOAD (UPDATED — REQUIRED FIELDS ADDED)
      const payload = {
        text: text.trim(),
        createdAt: serverTimestamp(),
        uid: user.uid,
        displayName: user.displayName || 'Anonymous',
        photoURL: postPhotoURL,
        imageURL,
        imagePath,

        // REQUIRED BY FIRESTORE RULES
        likes: [],
        pinned: false
      };

      console.debug("Creating post:", payload);

      if (!payload.uid) {
        throw new Error('missing-uid: auth currentUser.uid is null — please sign in again');
      }

      await addDoc(collection(db, 'posts'), payload);

      setText('');
      setImageFile(null);

    } catch (err) {
      console.error('Failed to create post', err);
      const anyErr = err as any;
      const code = anyErr?.code ? `${anyErr.code}` : null;
      const message = anyErr?.message ? `${anyErr.message}` : (err instanceof Error ? err.message : String(err));
      alert(code ? `Failed to post: ${code}: ${message}` : `Failed to post: ${message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="bg-gray-800 p-4 rounded-xl mb-6 border border-gray-700 shadow-lg">
      <textarea 
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="w-full bg-gray-900 text-white rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all resize-none"
        placeholder="Share something with the group..."
        rows={3}
      />

      {imageFile && (
        <div className="mt-3 relative inline-block">
          <div className="bg-gray-700 text-sm text-gray-200 px-3 py-1 rounded-full flex items-center gap-2">
            <span>📷 {imageFile.name}</span>
            <button 
              type="button"
              onClick={() => setImageFile(null)}
              className="hover:text-red-400"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      <div className="flex justify-between items-center mt-3">
        <label className="flex items-center gap-2 text-gray-400 hover:text-blue-400 cursor-pointer transition-colors">
          <ImageIcon size={20} />
          <span className="text-sm font-medium">Add Image</span>
          <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
        </label>

        <button 
          type="submit" 
          disabled={loading || (!text.trim() && !imageFile)} 
          className="bg-blue-600 px-6 py-2 rounded-lg text-white font-bold hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
        >
          {loading ? 'Posting...' : 'Post'}
        </button>
      </div>
    </form>
  );
}
