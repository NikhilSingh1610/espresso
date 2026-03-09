import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Home, BarChart2, Hash, User, ShieldAlert, Target } from 'lucide-react';
import { auth, db } from '../firebase';
import { doc, getDoc } from 'firebase/firestore';

interface SidebarProps {
  currentView: string;
  setView: (view: string) => void;
}

export default function Sidebar({ currentView, setView }: SidebarProps) {
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    const checkAdmin = async () => {
      if (!auth.currentUser) return;
      try {
        const userDoc = await getDoc(doc(db, 'users', auth.currentUser.uid));
        // Check both potential admin flag formats
        if (userDoc.exists() && (userDoc.data().role === 'admin' || userDoc.data().isAdmin === true)) {
          setIsAdmin(true);
        }
      } catch (e) {
        console.error("Error checking admin status", e);
      }
    };
    checkAdmin();
  }, []);

  const navItems = [
    { key: 'home', label: 'Home', icon: <Home size={20} /> },
    { key: 'rank', label: 'Rankings', icon: <BarChart2 size={20} /> },
    { key: 'topics', label: 'Topics', icon: <Hash size={20} /> },
    { key: 'profile', label: 'Profile', icon: <User size={20} /> },
  ];

  return (
    
    <nav className="w-full flex flex-col space-y-2 h-full">
        {navItems.map((item) => (
          <NavButton
            key={item.key}
            item={item}
            isActive={currentView === item.key}
            onClick={() => setView(item.key)}
          />
        ))}

        {/* Archery Game (opens full dashboard view) */}
        <NavButton
          item={{ key: 'archery', label: 'Archery', icon: <Target size={20} className="text-emerald-400" /> }}
          isActive={currentView === 'archery'}
          onClick={() => setView('archery')}
        />

        {/* Admin Link - Conditionally Rendered */}
        {isAdmin && (
          <>
            <div className="my-2 border-t border-white/5" />
            <NavButton
              item={{ key: 'admin', label: 'Admin Panel', icon: <ShieldAlert size={20} className="text-red-400" /> }}
              isActive={currentView === 'admin'}
              onClick={() => setView('admin')}
            />
          </>
        )}
    </nav>
  );
}

// Sub-component for individual buttons with Framer Motion & Espresso Theme
function NavButton({ item, isActive, onClick }: { item: any, isActive: boolean, onClick: () => void }) {
  return (
    <motion.button
      onClick={onClick}
      whileHover={{ x: 4, backgroundColor: 'rgba(255, 255, 255, 0.05)' }}
      whileTap={{ scale: 0.98 }}
      initial={false}
      animate={{
        // Orange-500 at 10% opacity for active state
        backgroundColor: isActive ? 'rgba(249, 115, 22, 0.1)' : 'transparent', 
        // Orange-400 for text
        color: isActive ? '#fb923c' : '#9ca3af', 
        borderColor: isActive ? 'rgba(249, 115, 22, 0.2)' : 'transparent'
      }}
      className={`w-full flex items-center gap-3 p-3 rounded-xl border transition-colors relative overflow-hidden group`}
    >
      {/* Active Indicator Bar */}
      {isActive && (
        <motion.div
          layoutId="activeTab"
          className="absolute left-0 top-2 bottom-2 w-1 bg-orange-500 rounded-r-full shadow-[0_0_12px_rgba(249,115,22,0.6)]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
        />
      )}
      
      <div className={`relative z-10 ${isActive ? 'text-orange-400' : 'text-gray-400 group-hover:text-gray-200'}`}>
        {item.icon}
      </div>
      <div className="font-medium relative z-10 text-sm tracking-wide">{item.label}</div>
    </motion.button>
  );
}