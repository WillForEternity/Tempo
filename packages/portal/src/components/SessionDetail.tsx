import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { 
  X, 
  GitBranch, 
  Folder, 
  Clock, 
  FileCode,
  Plus,
  Minus,
  AlertTriangle,
  StopCircle,
  Trash2,
  CheckCircle,
  GitMerge
} from 'lucide-react';
import { formatDistanceToNow, format } from 'date-fns';
import { useStore } from '../store';
import { EventTimeline } from './EventTimeline';
import { DiffPreview } from './DiffPreview';
import { OverlapBadge } from './OverlapBadge';

interface SessionDetailProps {
  sessionId: string;
}

export function SessionDetail({ sessionId }: SessionDetailProps) {
  const { 
    sessionDetail, 
    fetchSessionDetail, 
    selectSession,
    stopSession,
    deleteSession
  } = useStore();

  useEffect(() => {
    fetchSessionDetail(sessionId);
  }, [sessionId, fetchSessionDetail]);

  if (!sessionDetail) {
    return (
      <div className="p-6 flex items-center justify-center h-full">
        <div className="animate-pulse text-tempo-text-dim">Loading...</div>
      </div>
    );
  }

  const { session, events, gitStatus, diffStat, overlaps } = sessionDetail;

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      className="h-[calc(100vh-73px)] overflow-y-auto"
    >
      {/* Header */}
      <div className="sticky top-0 z-10 bg-tempo-surface border-b border-tempo-border p-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-medium text-tempo-text">
              {session.identity.name}
            </h2>
            <p className="text-sm text-tempo-text-dim">{session.task}</p>
          </div>
          <button
            onClick={() => selectSession(null)}
            className="p-2 hover:bg-tempo-surface-2 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-tempo-text-dim" />
          </button>
        </div>
      </div>

      <div className="p-4 space-y-6">
        {/* Workspace Info */}
        <section className="space-y-3">
          <h3 className="text-sm font-medium text-tempo-text-dim uppercase tracking-wider">
            Workspace
          </h3>
          <div className="space-y-2 text-sm">
            <InfoRow 
              icon={<GitBranch className="w-4 h-4" />} 
              label="Branch"
              value={session.workspace.branch}
              mono
            />
            <InfoRow 
              icon={<Folder className="w-4 h-4" />} 
              label="Worktree"
              value={session.workspace.worktreePath}
              mono
            />
            <InfoRow 
              icon={<Clock className="w-4 h-4" />} 
              label="Created"
              value={format(new Date(session.identity.createdAt), 'MMM d, yyyy h:mm a')}
            />
            <InfoRow 
              icon={<Clock className="w-4 h-4" />} 
              label="Last Activity"
              value={formatDistanceToNow(new Date(session.metrics.lastActivityAt), { addSuffix: true })}
            />
          </div>
        </section>

        {/* Git Status */}
        {gitStatus && (
          <section className="space-y-3">
            <h3 className="text-sm font-medium text-tempo-text-dim uppercase tracking-wider">
              Git Status
            </h3>
            <div className="p-3 bg-tempo-surface rounded-lg border border-tempo-border">
              <div className="flex items-center gap-4 text-sm">
                <span className="flex items-center gap-1">
                  <FileCode className="w-4 h-4 text-tempo-info" />
                  <span className="text-tempo-text">{diffStat?.filesChanged || 0} files</span>
                </span>
                <span className="flex items-center gap-1">
                  <Plus className="w-4 h-4 text-tempo-accent" />
                  <span className="text-tempo-accent">{diffStat?.insertions || 0}</span>
                </span>
                <span className="flex items-center gap-1">
                  <Minus className="w-4 h-4 text-tempo-error" />
                  <span className="text-tempo-error">{diffStat?.deletions || 0}</span>
                </span>
              </div>

              {gitStatus.ahead > 0 || gitStatus.behind > 0 ? (
                <div className="mt-2 pt-2 border-t border-tempo-border text-sm text-tempo-text-dim">
                  <span className="text-tempo-accent">{gitStatus.ahead} ahead</span>
                  {' / '}
                  <span className="text-tempo-warning">{gitStatus.behind} behind</span>
                  {gitStatus.upstream && (
                    <span className="ml-1">of {gitStatus.upstream}</span>
                  )}
                </div>
              ) : null}

              {gitStatus.hasConflicts && (
                <div className="mt-2 pt-2 border-t border-tempo-border">
                  <span className="flex items-center gap-1 text-tempo-error text-sm">
                    <AlertTriangle className="w-4 h-4" />
                    Has merge conflicts
                  </span>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Overlaps */}
        {overlaps.length > 0 && (
          <section className="space-y-3">
            <h3 className="text-sm font-medium text-tempo-text-dim uppercase tracking-wider flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-tempo-warning" />
              Overlaps
            </h3>
            <div className="space-y-2">
              {overlaps.map(overlap => (
                <OverlapBadge key={overlap.id} overlap={overlap} />
              ))}
            </div>
          </section>
        )}

        {/* Integration Readiness */}
        <section className="space-y-3">
          <h3 className="text-sm font-medium text-tempo-text-dim uppercase tracking-wider flex items-center gap-2">
            <GitMerge className="w-4 h-4 text-tempo-info" />
            Integration
          </h3>
          <div className="p-3 bg-tempo-surface rounded-lg border border-tempo-border space-y-2">
            <IntegrationCheck 
              label="Clean worktree"
              passed={!gitStatus?.hasStaged && !gitStatus?.hasUnstaged}
            />
            <IntegrationCheck 
              label="No conflicts"
              passed={!gitStatus?.hasConflicts}
            />
            <IntegrationCheck 
              label="No unresolved overlaps"
              passed={!overlaps.some(o => !o.acknowledged)}
            />
          </div>
        </section>

        {/* Diff Preview */}
        <section className="space-y-3">
          <h3 className="text-sm font-medium text-tempo-text-dim uppercase tracking-wider">
            Changes
          </h3>
          <DiffPreview sessionId={sessionId} diffStat={diffStat} />
        </section>

        {/* Event Timeline */}
        <section className="space-y-3">
          <h3 className="text-sm font-medium text-tempo-text-dim uppercase tracking-wider">
            Timeline
          </h3>
          <EventTimeline events={events} />
        </section>

        {/* Actions */}
        <section className="space-y-3 pb-6">
          <h3 className="text-sm font-medium text-tempo-text-dim uppercase tracking-wider">
            Actions
          </h3>
          <div className="flex gap-2">
            {session.status !== 'stopped' && (
              <button
                onClick={() => stopSession(sessionId)}
                className="flex items-center gap-2 px-3 py-2 bg-tempo-surface-2 text-tempo-text rounded-lg hover:bg-tempo-border transition-colors"
              >
                <StopCircle className="w-4 h-4" />
                Stop Session
              </button>
            )}
            <button
              onClick={() => {
                if (confirm('Delete this session? This cannot be undone.')) {
                  deleteSession(sessionId, true);
                }
              }}
              className="flex items-center gap-2 px-3 py-2 bg-tempo-error/10 text-tempo-error rounded-lg hover:bg-tempo-error/20 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          </div>
        </section>
      </div>
    </motion.div>
  );
}

function InfoRow({ 
  icon, 
  label, 
  value, 
  mono = false 
}: { 
  icon: React.ReactNode; 
  label: string; 
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start gap-2">
      <span className="text-tempo-text-dim mt-0.5">{icon}</span>
      <div className="min-w-0">
        <span className="text-tempo-text-dim">{label}:</span>
        <span className={`ml-2 text-tempo-text break-all ${mono ? 'font-mono text-xs' : ''}`}>
          {value}
        </span>
      </div>
    </div>
  );
}

function IntegrationCheck({ label, passed }: { label: string; passed: boolean }) {
  return (
    <div className="flex items-center gap-2 text-sm">
      {passed ? (
        <CheckCircle className="w-4 h-4 text-tempo-accent" />
      ) : (
        <X className="w-4 h-4 text-tempo-error" />
      )}
      <span className={passed ? 'text-tempo-text' : 'text-tempo-text-dim'}>
        {label}
      </span>
    </div>
  );
}
