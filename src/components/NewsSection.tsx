import { useEffect, useState } from 'react';
import { db } from '../firebase';
import { collection, query, where, orderBy, onSnapshot, getDocs } from 'firebase/firestore';
import { Bell, ChevronRight, ArrowRight} from 'lucide-react';

type NewsItem = { 
  id: string; 
  title?: string; 
  body?: string; 
  createdAt?: any;
  category?: string;
  important?: boolean; // Added optional support for highlighting specific items
};

export default function NewsSection() {
  const [news, setNews] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<NewsItem | null>(null);

  // --- LOGIC (Kept exactly as you had it for stability) ---
  useEffect(() => {
    const q = query(collection(db, 'news'), where('published', '==', true), orderBy('createdAt', 'desc'));
    
    const fallbackFetch = async () => {
      try {
        const snap = await getDocs(collection(db, 'news'));
        const items = snap.docs
          .map(d => ({ id: d.id, ...(d.data() as any) }))
          .filter(x => x.published === true)
          .sort((a, b) => {
            const at = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
            const bt = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
            return bt - at;
          });
        setNews(items);
        setLoading(false);
      } catch (e) {
        console.error('Fallback news fetch failed', e);
        setLoading(false);
      }
    };

    const unsub = onSnapshot(q, (snap) => {
      const items = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
      setNews(items);
      setLoading(false);
    }, async (err) => {
      const msg = err?.message || '';
      if (msg.includes('requires an index') || msg.includes('index is currently building')) {
        await fallbackFetch();
      } else {
        console.error('Failed to load news', err);
        setLoading(false);
      }
    });

    return () => unsub();
  }, []);

  const formatDate = (date: any) => {
    if (!date || typeof date.toDate !== 'function') return '';
    return date.toDate().toLocaleDateString('en-US', { 
      month: 'short', 
      day: 'numeric' 
    });
  };

  if (!loading && news.length === 0) return null;

  return (
    // CONTAINER: Deep black with a subtle gradient border feel
    <div className="relative w-full overflow-hidden bg-black/40 backdrop-blur-xl rounded-3xl border border-white/[0.08] shadow-2xl ring-1 ring-white/5">
      
      {/* DECORATION: Subtle ambient glow in the corner */}
      <div className="absolute -top-20 -right-20 w-64 h-64 bg-orange-500/10 blur-[80px] rounded-full pointer-events-none" />

      {/* HEADER */}
      <div className="relative px-6 py-5 border-b border-white/[0.06] flex justify-between items-center bg-white/[0.02]">
        <div className="flex items-center gap-3">
            <div className="relative">
                <div className="absolute inset-0 bg-orange-500 blur-[6px] opacity-20"></div>
                <Bell size={18} className="text-orange-500 relative z-10" />
            </div>
            <div className="flex flex-col">
                <h3 className="font-bold text-sm tracking-widest text-white/90 uppercase">
                    Updates
                </h3>
            </div>
        </div>

        {/* Live Pulse Badge */}
        {!loading && (
             <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/[0.03] border border-white/[0.05]">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-orange-500 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-orange-500"></span>
                </span>
                <span className="text-[10px] font-medium text-white/60">
                    {news.length}
                </span>
             </div>
        )}
      </div>

      {/* SCROLLABLE CONTENT AREA */}
      <div className="max-h-[400px] overflow-y-auto custom-scrollbar p-2 space-y-1">
        {loading ? (
          // Skeletons
          <div className="space-y-3 p-2">
            {[1, 2, 3].map(i => (
              <div key={i} className="flex flex-col gap-3 p-4 rounded-xl border border-white/5 bg-white/[0.02]">
                <div className="flex justify-between">
                    <div className="h-3 bg-white/10 rounded w-20 animate-pulse"></div>
                    <div className="h-3 bg-white/5 rounded w-10 animate-pulse"></div>
                </div>
                <div className="h-4 bg-white/10 rounded w-3/4 animate-pulse"></div>
                <div className="h-3 bg-white/5 rounded w-full animate-pulse"></div>
              </div>
            ))}
          </div>
        ) : (
          news.map((n) => (
            <div 
              key={n.id}
              role="button"
              tabIndex={0}
              onClick={() => setSelected(n)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setSelected(n); }}
              className="group relative p-4 rounded-xl transition-all duration-300 hover:bg-white/[0.03] border border-transparent hover:border-white/[0.08] cursor-pointer"
            >
              {/* Hover Accent Line */}
              <div className="absolute left-0 top-4 bottom-4 w-1 bg-orange-500 rounded-r-full opacity-0 group-hover:opacity-100 transition-opacity duration-300 shadow-[0_0_10px_rgba(249,115,22,0.5)]" />

              <div className="pl-2">
                {/* Meta Header */}
                <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                        {n.category && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-white/[0.05] text-gray-400 border border-white/[0.05] uppercase tracking-wider group-hover:border-orange-500/30 group-hover:text-orange-400 transition-colors">
                                {n.category}
                            </span>
                        )}
                        {/* Example of conditional 'Important' tag */}
                        {/* {n.body && n.body.length > 200 && (
                            // <span className="flex items-center gap-1 text-[9px] text-yellow-500/80 font-medium">
                            //     <Zap size={8} fill="currentColor" /> Featured
                            // </span>
                        )} */}
                    </div>
                    <span className="text-[10px] text-white/30 font-medium flex items-center ">
                        {formatDate(n.createdAt)}
                    </span>
                </div>
              

                <h4 className="text-white font-medium text-sm mb-1.5 leading-snug group-hover:text-white transition-colors">
                    {n.title}
                </h4>

                {/* Body Preview */}
                <p className="text-gray-200 text-xs leading-relaxed line-clamp-2 group-hover:text-gray-400 transition-colors">
                  {n.body}
                </p>
                
                {/* 'Read More' appearing on hover */}
                <div className="h-0 overflow-hidden group-hover:h-6 transition-all duration-300 mt-0 group-hover:mt-2 opacity-0 group-hover:opacity-100">
                    <div className="flex items-center gap-1 text-[10px] text-orange-400 font-medium">
                        Read full update <ArrowRight size={10} />
                    </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
      
      {/* Full update modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70" onClick={() => setSelected(null)} />
          <div className="relative z-10 w-full max-w-2xl bg-[#0b0b0b] rounded-2xl border border-white/5 p-6 text-white shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-xl font-bold mb-2">{selected.title}</h3>
                <div className="text-sm text-white/60 mb-4">{formatDate(selected.createdAt)}</div>
                <div className="prose prose-invert max-w-none text-sm leading-relaxed">{selected.body}</div>
              </div>
              <div className="flex-shrink-0">
                <button onClick={() => setSelected(null)} className="text-sm text-gray-300 hover:text-white bg-white/5 px-3 py-1 rounded">Close</button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Footer Gradient Fade */}
      <div className="absolute bottom-0 left-0 right-0 h-12 bg-gradient-to-t from-black/80 to-transparent pointer-events-none" />
      
      {/* Optional: 'View All' Footer */}
      {!loading && news.length > 4 && (
          <div className="relative px-4 py-3 bg-white/[0.02] border-t border-white/[0.05] backdrop-blur-sm z-10">
              <button className="text-xs font-medium text-gray-500 hover:text-white flex items-center justify-center gap-1 w-full transition-colors group">
                  View Archive
                  <ChevronRight size={12} className="group-hover:translate-x-1 transition-transform" />
              </button>
          </div>
      )}
    </div>
  );
}