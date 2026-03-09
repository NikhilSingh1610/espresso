import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { TrendingUp, Flame, Sparkles, Zap, MessageCircle, ThumbsUp, Eye } from 'lucide-react';
import { auth } from '../firebase';

interface Topic {
  id: string;
  title: string;
  description: string;
  category: string;
  icon: string;
  votes: string[];
  views: number;
  replies: number;
  createdAt: any;
  trending?: boolean;
}

const SAMPLE_TOPICS: Omit<Topic, 'id' | 'votes' | 'views' | 'replies' | 'createdAt'>[] = [
  { title: "DSA: Arrays vs Linked Lists", description: "Which one is better for interviews? Let's debate", category: "DSA", icon: "", trending: true },
  { title: "C++ vs Rust for systems programming", description: "Modern C++ or switch to Rust completely?", category: "CPP", icon: "", trending: true },
  { title: "IPL 2025 Predictions", description: "Who's winning this year? Hot takes only", category: "Cricket", icon: "", trending: true },
  { title: "Dynamic Programming is overrated", description: "Change my mind: DP problems are just memorization", category: "DSA", icon: "" },
  { title: "Best C++ IDE in 2025", description: "Visual Studio, CLion, or VSCode? Fight!", category: "CPP", icon: "" },
  { title: "Virat Kohli: GOAT or not?", description: "Settle the debate once and for all", category: "Cricket", icon: "" },
  { title: "AI will replace developers", description: "Hot take: coding will be obsolete in 5 years", category: "Tech", icon: "" },
  { title: "Coffee vs Energy Drinks", description: "What's your go-to fuel for all-nighters?", category: "Lifestyle", icon: "" },
  { title: "STL vs writing your own DS", description: "Should you really implement everything from scratch?", category: "CPP", icon: "" },
  { title: "Test cricket is dying", description: "Unpopular opinion: T20 killed the real game", category: "Cricket", icon: "" },
  { title: "Side projects that failed", description: "Share your epic fails and lessons learned", category: "Projects", icon: "" },
  { title: "Graphs: BFS or DFS first?", description: "What should beginners learn first?", category: "DSA", icon: "" },
];

export default function Topics() {
  const [topics, setTopics] = useState<Topic[]>([]);
  const [filter, setFilter] = useState<'all' | 'trending' | 'hot'>('all');
  const [hoveredTopic, setHoveredTopic] = useState<string | null>(null);

  useEffect(() => {
    // For demo: use sample topics (you can connect to Firestore later)
    const mockTopics: Topic[] = SAMPLE_TOPICS.map((t, i) => ({
      ...t,
      id: `topic-${i}`,
      votes: [],
      views: Math.floor(Math.random() * 500) + 50,
      replies: Math.floor(Math.random() * 50),
      createdAt: new Date(),
    }));
    setTopics(mockTopics);
  }, []);

  const handleVote = (topicId: string) => {
    if (!auth.currentUser) return;
    
    setTopics(prev => prev.map(t => {
      if (t.id === topicId) {
        const hasVoted = t.votes.includes(auth.currentUser!.uid);
        return {
          ...t,
          votes: hasVoted 
            ? t.votes.filter(uid => uid !== auth.currentUser!.uid)
            : [...t.votes, auth.currentUser!.uid]
        };
      }
      return t;
    }));
  };

  const filteredTopics = topics.filter(t => {
    if (filter === 'trending') return t.trending;
    if (filter === 'hot') return t.votes.length > 0;
    return true;
  });

  return (
    <div className="p-6 max-w-5xl mx-auto">
      {/* Header */}
      <motion.div 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-8"
      >
        <div className="flex items-center gap-3 mb-2">
          <Flame className="text-orange-500" size={32} />
          <h1 className="text-4xl font-bold text-white">Hot Topics</h1>
          <Sparkles className="text-yellow-400" size={24} />
        </div>
        <p className="text-gray-400">Join the conversation on what's buzzing right now</p>
      </motion.div>

      {/* Filter Tabs */}
      <div className="flex gap-3 mb-6">
        {(['all', 'trending', 'hot'] as const).map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-4 py-2 rounded-xl font-semibold transition-all ${
              filter === f 
                ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/30' 
                : 'bg-white/5 text-gray-400 hover:bg-white/10'
            }`}
          >
            {f === 'trending' && <TrendingUp size={16} className="inline mr-1" />}
            {f === 'hot' && <Flame size={16} className="inline mr-1" />}
            {f.charAt(0).toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>

      {/* Topics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredTopics.map((topic, index) => {
          const isVoted = auth.currentUser && topic.votes.includes(auth.currentUser.uid);
          
          return (
            <motion.div
              key={topic.id}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: index * 0.05 }}
              onMouseEnter={() => setHoveredTopic(topic.id)}
              onMouseLeave={() => setHoveredTopic(null)}
              className={`
                relative bg-[#1c1917]/60 backdrop-blur-md rounded-2xl p-5 border 
                ${topic.trending ? 'border-orange-500/50 shadow-orange-500/20 shadow-lg' : 'border-white/10'}
                hover:border-orange-500/70 transition-all cursor-pointer group
              `}
            >
              {/* Trending Badge */}
              {topic.trending && (
                <div className="absolute -top-2 -right-2 bg-orange-500 text-white text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1 shadow-lg">
                  <Zap size={12} fill="currentColor" />
                  TRENDING
                </div>
              )}

              {/* Icon & Title */}
              <div className="flex items-start gap-3 mb-3">
                <div className="text-4xl">{topic.icon}</div>
                <div className="flex-1">
                  <h3 className="text-lg font-bold text-white group-hover:text-orange-400 transition-colors">
                    {topic.title}
                  </h3>
                  <p className="text-sm text-gray-400 mt-1">{topic.description}</p>
                </div>
              </div>

              {/* Stats Bar */}
              <div className="flex items-center justify-between mt-4 pt-3 border-t border-white/5">
                <div className="flex gap-4 text-sm text-gray-500">
                  <span className="flex items-center gap-1">
                    <Eye size={14} />
                    {topic.views}
                  </span>
                  <span className="flex items-center gap-1">
                    <MessageCircle size={14} />
                    {topic.replies}
                  </span>
                </div>

                {/* Vote Button */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleVote(topic.id);
                  }}
                  className={`flex items-center gap-2 px-3 py-1 rounded-lg font-semibold transition-all ${
                    isVoted
                      ? 'bg-orange-500 text-white'
                      : 'bg-white/5 text-gray-400 hover:bg-white/10'
                  }`}
                >
                  <ThumbsUp size={14} fill={isVoted ? 'currentColor' : 'none'} />
                  {topic.votes.length}
                </button>
              </div>

              {/* Hover Glow Effect */}
              {hoveredTopic === topic.id && (
                <motion.div
                  layoutId="topic-glow"
                  className="absolute inset-0 bg-gradient-to-br from-orange-500/10 to-transparent rounded-2xl pointer-events-none"
                  transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                />
              )}
            </motion.div>
          );
        })}
      </div>

      {/* Empty State */}
      {filteredTopics.length === 0 && (
        <div className="text-center py-12">
          <p className="text-gray-400 text-lg">No topics found in this category</p>
        </div>
      )}

      {/* Footer CTA */}
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.5 }}
        className="mt-8 bg-gradient-to-r from-orange-500/10 to-purple-500/10 border border-orange-500/30 rounded-2xl p-6 text-center"
      >
        <h3 className="text-xl font-bold text-white mb-2">Have a topic idea?</h3>
        <p className="text-gray-400 mb-4">Send suggestions from your <span className="text-orange-400 font-semibold">Profile</span> page</p>
        <div className="flex justify-center gap-2">
          <Sparkles className="text-yellow-400" size={20} />
          <Sparkles className="text-orange-400" size={20} />
          <Sparkles className="text-purple-400" size={20} />
        </div>
      </motion.div>
    </div>
  );
}
