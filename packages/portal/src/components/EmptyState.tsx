import { motion } from 'framer-motion';
import { GitBranch, Plus } from 'lucide-react';
import { useStore } from '../store';

export function EmptyState() {
  const { setShowNewSession } = useStore();

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center py-20 px-6"
    >
      {/* Animated illustration */}
      <div className="relative mb-8">
        <motion.div
          animate={{ 
            scale: [1, 1.05, 1],
            opacity: [0.5, 0.8, 0.5]
          }}
          transition={{ 
            duration: 3,
            repeat: Infinity,
            ease: "easeInOut"
          }}
          className="absolute inset-0 bg-tempo-accent/10 rounded-full blur-2xl"
        />
        <div className="relative p-8 bg-tempo-surface rounded-2xl border border-tempo-border">
          <svg width="80" height="80" viewBox="0 0 32 32" fill="none">
            <rect width="32" height="32" rx="6" fill="#272822"/>
            <path d="M8 10L16 6L24 10V22L16 26L8 22V10Z" stroke="#a6e22e" strokeWidth="2" fill="none"/>
            <circle cx="16" cy="16" r="3" fill="#a6e22e"/>
            <path d="M16 13V8" stroke="#66d9ef" strokeWidth="1.5"/>
            <path d="M13.5 14.5L9.5 11.5" stroke="#fd971f" strokeWidth="1.5"/>
            <path d="M18.5 14.5L22.5 11.5" stroke="#ae81ff" strokeWidth="1.5"/>
          </svg>
        </div>
      </div>

      <h2 className="text-2xl font-semibold text-tempo-text mb-2">
        No Active Sessions
      </h2>
      
      <p className="text-tempo-text-dim text-center max-w-md mb-6">
        Start a new agent session to begin orchestrating parallel work. 
        Each session gets its own isolated worktree and branch for safe development.
      </p>

      <div className="flex items-center gap-4">
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setShowNewSession(true)}
          className="flex items-center gap-2 px-5 py-3 bg-tempo-accent text-tempo-bg font-medium rounded-lg hover:bg-tempo-accent/90 transition-colors"
        >
          <Plus className="w-5 h-5" />
          Create Session
        </motion.button>
      </div>

      {/* Features preview */}
      <div className="mt-12 grid grid-cols-3 gap-8 max-w-2xl">
        <Feature
          icon={<GitBranch className="w-5 h-5" />}
          title="Isolated Worktrees"
          description="Each agent works in its own space"
        />
        <Feature
          icon={
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9 12l2 2 4-4"/>
              <circle cx="12" cy="12" r="10"/>
            </svg>
          }
          title="Truthful Attribution"
          description="Know exactly who changed what"
        />
        <Feature
          icon={
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
              <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
            </svg>
          }
          title="Overlap Detection"
          description="Catch conflicts before they happen"
        />
      </div>
    </motion.div>
  );
}

function Feature({ 
  icon, 
  title, 
  description 
}: { 
  icon: React.ReactNode; 
  title: string; 
  description: string;
}) {
  return (
    <div className="text-center">
      <div className="inline-flex p-3 bg-tempo-surface-2 rounded-xl text-tempo-accent mb-3">
        {icon}
      </div>
      <h3 className="text-sm font-medium text-tempo-text mb-1">{title}</h3>
      <p className="text-xs text-tempo-text-dim">{description}</p>
    </div>
  );
}
