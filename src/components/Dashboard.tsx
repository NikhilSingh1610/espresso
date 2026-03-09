import { auth } from '../firebase';
import PollCard from './PollCard';
import NewsSection from './NewsSection';
import CreatePost from './CreatePost';
import PostFeed from './PostFeed';
import Sidebar from './Sidebar';
import Admin from './Admin';
import Profile from './Profile';
import Ranking from './Ranking';
import Topics from './Topics';
import OnlineTicTacToePanel from './OnlineTicTacToePanel';
import { LogOut, Menu, Plus, X } from 'lucide-react';
import { useState, useEffect } from 'react';

export default function Dashboard() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isPostModalOpen, setIsPostModalOpen] = useState(false);
  const [view, setView] = useState('home');
  const [GameComp, setGameComp] = useState<any | null>(null);
  const [scrolled, setScrolled] = useState(false);

  // Handle scroll effect for sticky header
  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Load the Archery game component on-demand when user switches to the view
  useEffect(() => {
    let mounted = true;
    if (view === 'archery' && !GameComp) {
      (async () => {
        const mod = await import('./ArcheryGame');
        if (!mounted) return;
        setGameComp(() => mod.default);
      })();
    }
    return () => { mounted = false; };
  }, [view, GameComp]);

  return (
    <div className="min-h-screen bg-[#0c0a09] text-gray-200 font-sans relative selection:bg-orange-500/30 selection:text-orange-200">
      
      {/* --- AMBIENT GLOW EFFECTS --- */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
        <div className="absolute top-[-10%] left-[-10%] w-[500px] h-[500px] bg-orange-600/10 rounded-full blur-[120px] mix-blend-screen opacity-50"></div>
        <div className="absolute bottom-[-10%] right-[-5%] w-[600px] h-[600px] bg-indigo-900/20 rounded-full blur-[120px] mix-blend-screen opacity-30"></div>
        <div className="absolute inset-0 opacity-[0.04] bg-[url('https://grainy-gradients.vercel.app/noise.svg')]"></div>
      </div>

      {/* --- MOBILE HEADER --- */}
      <div className={`sticky top-0 z-50 md:hidden flex justify-between items-center px-4 py-3 transition-all duration-300 ${scrolled ? 'bg-[#0c0a09]/80 backdrop-blur-xl border-b border-white/5' : 'bg-transparent'}`}>
        <div className="flex items-center gap-2">
             <div className="w-8 h-8 rounded-xl bg-black flex items-center justify-center text-white shadow-lg shadow-orange-900/20 overflow-hidden">
              <img src="/logo.png" alt="Espresso logo" className="w-full h-full object-cover" />
            </div>
            <h1 className="text-lg font-bold tracking-tight text-white">Espresso</h1>
        </div>
        <div className="flex gap-2">
            <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="p-2 rounded-full hover:bg-white/5 active:scale-95 transition-all text-gray-400 hover:text-white">
              <Menu size={20} />
            </button>
        </div>
      </div>

      {/* --- MAIN GRID LAYOUT --- */}
      <div className="relative z-10 container mx-auto px-4 md:px-6 py-4 md:py-8 max-w-[1600px]">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-10 items-start">
          
          {/* --- LEFT COLUMN: SIDEBAR --- */}
          <aside className={`
            md:col-span-3 lg:col-span-2 
            fixed inset-y-0 left-0 z-40 w-72 md:w-full
            bg-[#1c1917]/95 backdrop-blur-xl md:bg-transparent md:backdrop-blur-none
            transform transition-transform duration-300 ease-in-out 
            md:transform-none md:block 
            md:sticky md:top-8 md:self-start md:h-[calc(100vh-4rem)]
            border-r border-white/5 md:border-r-0 shadow-2xl md:shadow-none
            ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}
          `}>
             <div className="h-full flex flex-col gap-6 p-5 md:p-0">
               <div className="hidden md:flex items-center gap-3 px-2">
                  <div className="w-9 h-9 rounded-xl bg-black text-white flex items-center justify-center shadow-lg shadow-orange-500/10 overflow-hidden">
                    <img src="/logo.png" alt="Espresso" className="w-full h-full object-cover" />
                  </div>
                  <span className="text-xl font-bold text-white tracking-tight">Espresso</span>
               </div>

               <div className="flex-1 overflow-y-auto no-scrollbar bg-[#1c1917]/40 border border-white/5 rounded-2xl p-2 backdrop-blur-md">
                  <Sidebar currentView={view} setView={setView} />
               </div>

               <div className="mt-auto bg-[#1c1917] border border-white/5 rounded-2xl p-3 flex items-center justify-between shadow-lg cursor-pointer group hover:border-white/10 transition-all">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-orange-500 to-amber-500 p-[1px]">
                       {auth.currentUser?.photoURL ? (
                         <img src={auth.currentUser.photoURL} alt="User" className="rounded-full bg-[#0c0a09]" />
                       ) : (
                         <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${auth.currentUser?.email}`} alt="User" className="rounded-full bg-[#0c0a09]" />
                       )}
                    </div>
                    <div className="flex flex-col">
                      <span className="text-sm font-semibold text-gray-200 group-hover:text-orange-400 transition-colors">
                        {auth.currentUser?.displayName?.split(' ')[0] || 'User'}
                      </span>
                      {/* <span className="text-[11px] text-gray-500">Premium Member</span> */}
                    </div>
                  </div>
                  <button onClick={() => auth.signOut()} className="text-gray-500 hover:text-red-400 transition-colors p-2 rounded-full hover:bg-white/5">
                    <LogOut size={16} />
                  </button>
               </div>
             </div>
          </aside>

          {/* Mobile Menu Backdrop */}
          {mobileMenuOpen && (
            <div className="fixed inset-0 bg-black/60 z-30 backdrop-blur-sm md:hidden" onClick={() => setMobileMenuOpen(false)} />
          )}

          {/* --- CENTER COLUMN: FEED --- */}
          <main className="md:col-span-9 lg:col-span-7 flex flex-col gap-6 min-w-0 pb-28 md:pb-10">
            {view === 'admin' ? (
              <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                <Admin />
              </div>
            ) : view === 'archery' ? (
              <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 h-[calc(100vh-4rem)]">
                {GameComp ? (
                  <div className="h-full">
                    <GameComp onClose={() => setView('home')} embed />
                  </div>
                ) : (
                  <div className="flex items-center justify-center h-full text-gray-400">Loading game…</div>
                )}
              </div>
            ) : view === 'topics' ? (
              <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                <Topics />
              </div>
            ) : view === 'rank' ? (
              <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                <Ranking />
              </div>
            ) : view === 'profile' ? (
              <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                <Profile />
              </div>
            ) : (
              <>
                <div className="bg-[#1c1917]/60 backdrop-blur-md rounded-3xl overflow-hidden shadow-2xl border border-white/5">
                   <NewsSection />
                </div>

                <div className="bg-gradient-to-b from-[#1c1917] to-[#0c0a09] rounded-3xl p-1 border border-white/5 shadow-lg">
                   <PollCard />
                </div>

                <div className="relative py-4 flex items-center justify-center">
                   <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-white/5"></div>
                   </div>
                   <div className="relative bg-[#0c0a09] px-4 text-xs font-bold text-gray-600 uppercase tracking-widest">
                      Live Feed
                   </div>
                </div>

                <PostFeed />
              </>
            )}
          </main>

          <aside className="hidden lg:col-span-3 lg:block h-[calc(100vh-4rem)] sticky top-8 self-start">
            <OnlineTicTacToePanel />
          </aside>

        </div>
      </div>

      {/* --- FLOATING ACTION BUTTON (CENTERED) --- */}
      {/* Fixed to bottom center:
         bottom-8 left-1/2 transform -translate-x-1/2
      */}
      <div className="fixed bottom-8 left-1/2 transform -translate-x-1/2 z-50">
        <button
          onClick={() => setIsPostModalOpen(true)}
          className="group flex items-center justify-center w-16 h-16 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-full shadow-[0_0_40px_rgba(79,70,229,0.5)] transition-all hover:scale-110 active:scale-95 border border-white/20 hover:border-white/40"
        >
          <Plus size={30} className="group-hover:rotate-90 transition-transform duration-300 ease-out" />
        </button>
      </div>

      {/* --- MODAL --- */}
      {isPostModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200" onClick={() => setIsPostModalOpen(false)}></div>
          <div className="relative w-full max-w-lg bg-[#151515] rounded-3xl shadow-2xl animate-in zoom-in-95 slide-in-from-bottom-8 duration-300 border border-white/10 overflow-hidden">
            <div className="px-6 py-4 border-b border-white/5 flex justify-between items-center bg-white/5">
               <h3 className="text-base font-semibold text-white">Create New Post</h3>
               <button onClick={() => setIsPostModalOpen(false)} className="text-gray-400 hover:text-white transition-colors p-1.5 rounded-full hover:bg-white/10">
                 <X size={20} />
               </button>
            </div>
            <div className="p-1">
              <CreatePost />
            </div>
          </div>
        </div>
      )}

    </div>
  );
}