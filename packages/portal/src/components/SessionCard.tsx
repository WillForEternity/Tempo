import { motion } from 'framer-motion';
import { 
  GitBranch, 
  Clock, 
  FileCode, 
  Plus, 
  Minus, 
  AlertTriangle,
  CheckCircle,
  XCircle,
  Loader,
  Pause
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { useStore } from '../store';
import type { SessionSummary } from '@tempo/shared';

interface SessionCardProps {
  session: SessionSummary;
  compact?: boolean;
}

export function SessionCard({ session, compact = false }: SessionCardProps) {
  const { selectSession, selectedSessionId } = useStore();
  const isSelected = selectedSessionId === session.id;

  const statusConfig = getStatusConfig(session.status);

  return (
    <motion.div
      whileHover={{ scale: 1.01 }}
      whileTap={{ scale: 0.99 }}
      onClick={() => selectSession(isSelected ? null : session.id)}
      className={`
        relative p-4 rounded-lg border cursor-pointer transition-all
        ${isSelected 
          ? 'bg-tempo-surface-2 border-tempo-accent' 
          : 'bg-tempo-surface border-tempo-border hover:border-tempo-text-dim'
        }
        ${compact ? 'py-2' : ''}
      `}
    >
      {/* Status indicator line */}
      <div 
        className={`absolute left-0 top-0 bottom-0 w-1 rounded-l-lg ${statusConfig.bg}`}
      />

      <div className="flex items-start gap-3">
        {/* Status icon */}
        <div className={`p-2 rounded-lg ${statusConfig.bg}/10`}>
          <statusConfig.icon className={`w-4 h-4 ${statusConfig.color}`} />
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          {/* Header */}
          <div className="flex items-center gap-2 mb-1">
            <h3 className="font-medium text-tempo-text truncate">
              {session.name}
            </h3>
            {session.hasOverlaps && (
              <span className="flex items-center gap-1 px-1.5 py-0.5 text-xs rounded bg-tempo-warning/10 text-tempo-warning">
                <AlertTriangle className="w-3 h-3" />
                Overlap
              </span>
            )}
            {session.isReadyToIntegrate && (
              <span className="flex items-center gap-1 px-1.5 py-0.5 text-xs rounded bg-tempo-accent/10 text-tempo-accent">
                <CheckCircle className="w-3 h-3" />
                Ready
              </span>
            )}
          </div>

          {/* Task description */}
          {!compact && (
            <p className="text-sm text-tempo-text-dim truncate mb-2">
              {session.task}
            </p>
          )}

          {/* Meta row */}
          <div className="flex items-center gap-4 text-xs text-tempo-text-dim">
            {/* Branch */}
            <span className="flex items-center gap-1 font-mono truncate max-w-[150px]">
              <GitBranch className="w-3 h-3 flex-shrink-0" />
              {formatBranch(session.branch)}
            </span>

            {/* Last activity */}
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {formatDistanceToNow(new Date(session.lastActivityAt), { addSuffix: true })}
            </span>

            {/* Files changed */}
            {session.filesChanged > 0 && (
              <span className="flex items-center gap-2">
                <span className="flex items-center gap-0.5">
                  <FileCode className="w-3 h-3" />
                  {session.filesChanged}
                </span>
                <span className="flex items-center gap-1">
                  <Plus className="w-3 h-3 text-tempo-accent" />
                  <span className="text-tempo-accent">{session.insertions}</span>
                </span>
                <span className="flex items-center gap-1">
                  <Minus className="w-3 h-3 text-tempo-error" />
                  <span className="text-tempo-error">{session.deletions}</span>
                </span>
              </span>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

function getStatusConfig(status: string) {
  switch (status) {
    case 'running':
      return {
        icon: Loader,
        color: 'text-tempo-accent',
        bg: 'bg-tempo-accent',
        label: 'Running'
      };
    case 'idle':
      return {
        icon: Pause,
        color: 'text-tempo-purple',
        bg: 'bg-tempo-purple',
        label: 'Idle'
      };
    case 'ready':
      return {
        icon: CheckCircle,
        color: 'text-tempo-info',
        bg: 'bg-tempo-info',
        label: 'Ready'
      };
    case 'blocked':
      return {
        icon: AlertTriangle,
        color: 'text-tempo-warning',
        bg: 'bg-tempo-warning',
        label: 'Blocked'
      };
    case 'errored':
      return {
        icon: XCircle,
        color: 'text-tempo-error',
        bg: 'bg-tempo-error',
        label: 'Error'
      };
    case 'stopped':
      return {
        icon: XCircle,
        color: 'text-tempo-text-dim',
        bg: 'bg-tempo-text-dim',
        label: 'Stopped'
      };
    default:
      return {
        icon: Loader,
        color: 'text-tempo-text-dim',
        bg: 'bg-tempo-text-dim',
        label: status
      };
  }
}

function formatBranch(branch: string): string {
  // Shorten long branch names
  if (branch.length > 30) {
    const parts = branch.split('/');
    if (parts.length > 2) {
      return `${parts[0]}/.../${parts[parts.length - 1]}`;
    }
  }
  return branch;
}
