import { motion } from 'framer-motion';
import { LogOut, Search } from 'lucide-react';
import { auth } from '../firebase';

export default function TopBar() {
  return (
    <motion.header initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.35 }} className="w-full bg-gradient-to-r from-gray-900 via-gray-800 to-gray-900 p-4 rounded-2xl mb-4 flex items-center justify-between border border-gray-800">
      <div className="flex items-center gap-3">
        <div className="text-2xl font-extrabold text-blue-400">GroupDash</div>
        <div className="hidden md:flex items-center bg-gray-900 border border-gray-800 rounded-full px-3 py-1 text-sm text-gray-400">
          <Search size={14} className="mr-2" />
          <input placeholder="Search" className="bg-transparent outline-none text-sm text-gray-300" />
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button onClick={() => auth.signOut()} className="bg-gray-800 hover:bg-gray-700 px-3 py-2 rounded-full text-sm text-white shadow-sm"> <LogOut size={16} /> </button>
      </div>
    </motion.header>
  );
}
