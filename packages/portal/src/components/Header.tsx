import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Activity, GitBranch, AlertTriangle, Wand2, Settings } from 'lucide-react';
import { useStore } from '../store';
import { OrchestrationWizard } from './OrchestrationWizard';
import { SettingsModal } from './SettingsModal';
import type { OrchestrationPlan } from '@tempo/shared';

export function Header() {
  const { connected, sessions, overlaps, setShowNewSession, fetchSessions } = useStore();
  const [showOrchestrator, setShowOrchestrator] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const handleExecutePlan = async (plan: OrchestrationPlan) => {
    const response = await fetch('/api/orchestrate/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan }),
    });
    
    const data = await response.json();
    if (!data.success) {
      throw new Error(data.error);
    }
    
    // Refresh sessions
    await fetchSessions();
  };

  const activeSessions = sessions.filter(s => s.status !== 'stopped').length;
  const totalFilesChanged = sessions.reduce((acc, s) => acc + s.filesChanged, 0);
  const unacknowledgedOverlaps = overlaps.filter(o => !o.acknowledged).length;

  return (
    <header className="sticky top-0 z-50 bg-tempo-surface border-b border-tempo-border">
      <div className="flex items-center justify-between px-6 py-4">
        {/* Logo */}
        <div className="flex items-center gap-3">
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="flex items-center gap-2"
          >
            <svg width="28" height="28" viewBox="0 0 32 32" fill="none">
              <rect width="32" height="32" rx="6" fill="#272822"/>
              <path d="M8 10L16 6L24 10V22L16 26L8 22V10Z" stroke="#a6e22e" strokeWidth="2" fill="none"/>
              <circle cx="16" cy="16" r="3" fill="#a6e22e"/>
              <path d="M16 13V8" stroke="#66d9ef" strokeWidth="1.5"/>
              <path d="M13.5 14.5L9.5 11.5" stroke="#fd971f" strokeWidth="1.5"/>
              <path d="M18.5 14.5L22.5 11.5" stroke="#ae81ff" strokeWidth="1.5"/>
            </svg>
            <span className="font-semibold text-lg text-tempo-text">Tempo</span>
          </motion.div>

          {/* Connection indicator */}
          <div className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-xs ${
            connected 
              ? 'bg-tempo-accent/10 text-tempo-accent' 
              : 'bg-tempo-error/10 text-tempo-error'
          }`}>
            <span className={`w-1.5 h-1.5 rounded-full ${
              connected ? 'bg-tempo-accent animate-pulse-slow' : 'bg-tempo-error'
            }`} />
            {connected ? 'Connected' : 'Disconnected'}
          </div>
        </div>

        {/* Stats */}
        <div className="flex items-center gap-6">
          <Stat 
            icon={<Activity className="w-4 h-4" />} 
            label="Active" 
            value={activeSessions}
            color="text-tempo-accent"
          />
          <Stat 
            icon={<GitBranch className="w-4 h-4" />} 
            label="Files Changed" 
            value={totalFilesChanged}
            color="text-tempo-info"
          />
          {unacknowledgedOverlaps > 0 && (
            <Stat 
              icon={<AlertTriangle className="w-4 h-4" />} 
              label="Overlaps" 
              value={unacknowledgedOverlaps}
              color="text-tempo-warning"
            />
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-3">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setShowSettings(true)}
            className="p-2 text-tempo-text-dim hover:text-tempo-text hover:bg-tempo-surface-2 rounded-lg transition-colors"
            title="Settings"
          >
            <Settings className="w-5 h-5" />
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setShowOrchestrator(true)}
            className="flex items-center gap-2 px-4 py-2 bg-tempo-surface-2 text-tempo-text font-medium rounded-lg hover:bg-tempo-border transition-colors"
          >
            <Wand2 className="w-4 h-4" />
            Orchestrate
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setShowNewSession(true)}
            className="flex items-center gap-2 px-4 py-2 bg-tempo-accent text-tempo-bg font-medium rounded-lg hover:bg-tempo-accent/90 transition-colors"
          >
            <Plus className="w-4 h-4" />
            New Session
          </motion.button>
        </div>
      </div>

      {/* Orchestration Wizard */}
      {showOrchestrator && (
        <OrchestrationWizard 
          onClose={() => setShowOrchestrator(false)}
          onExecute={handleExecutePlan}
        />
      )}

      {/* Settings Modal */}
      <AnimatePresence>
        {showSettings && (
          <SettingsModal onClose={() => setShowSettings(false)} />
        )}
      </AnimatePresence>
    </header>
  );
}

function Stat({ icon, label, value, color }: { 
  icon: React.ReactNode; 
  label: string; 
  value: number;
  color: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className={color}>{icon}</span>
      <div className="text-sm">
        <span className={`font-mono font-medium ${color}`}>{value}</span>
        <span className="text-tempo-text-dim ml-1">{label}</span>
      </div>
    </div>
  );
}
