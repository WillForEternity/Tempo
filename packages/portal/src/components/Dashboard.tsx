import { motion } from 'framer-motion';
import { useStore } from '../store';
import { SessionCard } from './SessionCard';
import { EmptyState } from './EmptyState';
import type { SessionSummary } from '@tempo/shared';

export function Dashboard() {
  const { sessions, filter } = useStore();

  // Filter sessions
  let filteredSessions = sessions;
  
  if (filter.status.length > 0) {
    filteredSessions = filteredSessions.filter(s => filter.status.includes(s.status));
  }
  
  if (filter.search) {
    const search = filter.search.toLowerCase();
    filteredSessions = filteredSessions.filter(s => 
      s.name.toLowerCase().includes(search) ||
      s.task.toLowerCase().includes(search) ||
      s.branch.toLowerCase().includes(search)
    );
  }

  // Group by status
  const running = filteredSessions.filter(s => s.status === 'running');
  const idle = filteredSessions.filter(s => s.status === 'idle');
  const ready = filteredSessions.filter(s => s.status === 'ready');
  const blocked = filteredSessions.filter(s => s.status === 'blocked' || s.status === 'errored');
  const stopped = filteredSessions.filter(s => s.status === 'stopped');

  const hasAnySessions = sessions.length > 0;

  return (
    <div className="p-6">
      {!hasAnySessions ? (
        <EmptyState />
      ) : (
        <div className="space-y-8">
          {/* Running Sessions */}
          {running.length > 0 && (
            <SessionGroup 
              title="Running" 
              sessions={running} 
              color="text-tempo-accent"
            />
          )}

          {/* Blocked/Errored Sessions */}
          {blocked.length > 0 && (
            <SessionGroup 
              title="Needs Attention" 
              sessions={blocked} 
              color="text-tempo-warning"
            />
          )}

          {/* Ready to Integrate */}
          {ready.length > 0 && (
            <SessionGroup 
              title="Ready to Integrate" 
              sessions={ready} 
              color="text-tempo-info"
            />
          )}

          {/* Idle Sessions */}
          {idle.length > 0 && (
            <SessionGroup 
              title="Idle" 
              sessions={idle} 
              color="text-tempo-purple"
            />
          )}

          {/* Stopped Sessions */}
          {stopped.length > 0 && (
            <SessionGroup 
              title="Stopped" 
              sessions={stopped} 
              color="text-tempo-text-dim"
              collapsed
            />
          )}
        </div>
      )}
    </div>
  );
}

function SessionGroup({ 
  title, 
  sessions, 
  color,
  collapsed = false 
}: { 
  title: string; 
  sessions: SessionSummary[];
  color: string;
  collapsed?: boolean;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-3"
    >
      <h2 className={`text-sm font-medium uppercase tracking-wider ${color}`}>
        {title}
        <span className="text-tempo-text-dim ml-2 font-mono">{sessions.length}</span>
      </h2>
      
      <div className={`grid gap-3 ${collapsed ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2 xl:grid-cols-3'}`}>
        {sessions.map((session, index) => (
          <motion.div
            key={session.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05 }}
          >
            <SessionCard session={session} compact={collapsed} />
          </motion.div>
        ))}
      </div>
    </motion.section>
  );
}
