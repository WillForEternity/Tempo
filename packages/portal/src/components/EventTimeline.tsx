import { formatDistanceToNow } from 'date-fns';
import { 
  GitBranch, 
  FileCode, 
  Terminal, 
  GitCommit,
  AlertTriangle,
  CheckCircle,
  Play,
  Pause,
  XCircle
} from 'lucide-react';
import type { TempoEvent } from '@tempo/shared';

interface EventTimelineProps {
  events: TempoEvent[];
}

export function EventTimeline({ events }: EventTimelineProps) {
  if (events.length === 0) {
    return (
      <div className="text-sm text-tempo-text-dim text-center py-4">
        No events yet
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {events.slice(0, 20).map(event => (
        <EventItem key={event.id} event={event} />
      ))}
      {events.length > 20 && (
        <div className="text-xs text-tempo-text-dim text-center py-2">
          + {events.length - 20} more events
        </div>
      )}
    </div>
  );
}

function EventItem({ event }: { event: TempoEvent }) {
  const config = getEventConfig(event);
  
  return (
    <div className="flex gap-3 text-sm">
      <div className={`p-1.5 rounded ${config.bg} flex-shrink-0`}>
        <config.icon className={`w-3.5 h-3.5 ${config.color}`} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-tempo-text">{config.title}</p>
        {config.detail && (
          <p className="text-tempo-text-dim text-xs truncate">{config.detail}</p>
        )}
      </div>
      <div className="text-xs text-tempo-text-dim flex-shrink-0">
        {formatDistanceToNow(new Date(event.timestamp), { addSuffix: true })}
      </div>
    </div>
  );
}

function getEventConfig(event: TempoEvent) {
  const payload = 'payload' in event ? event.payload : {};
  
  switch (event.type) {
    case 'session.created':
      return {
        icon: Play,
        color: 'text-tempo-accent',
        bg: 'bg-tempo-accent/10',
        title: 'Session created',
        detail: (payload as { task?: string }).task,
      };
    
    case 'session.status_changed':
      const statusPayload = payload as { newStatus?: string; reason?: string };
      return {
        icon: statusPayload.newStatus === 'running' ? Play : Pause,
        color: statusPayload.newStatus === 'running' ? 'text-tempo-accent' : 'text-tempo-purple',
        bg: statusPayload.newStatus === 'running' ? 'bg-tempo-accent/10' : 'bg-tempo-purple/10',
        title: `Status: ${statusPayload.newStatus}`,
        detail: statusPayload.reason,
      };
    
    case 'session.stopped':
      return {
        icon: XCircle,
        color: 'text-tempo-text-dim',
        bg: 'bg-tempo-text-dim/10',
        title: 'Session stopped',
        detail: (payload as { reason?: string }).reason,
      };
    
    case 'worktree.created':
      const wtPayload = payload as { branch?: string };
      return {
        icon: GitBranch,
        color: 'text-tempo-info',
        bg: 'bg-tempo-info/10',
        title: 'Worktree created',
        detail: wtPayload.branch,
      };
    
    case 'git.files_changed':
      const fcPayload = payload as { diffStat?: { filesChanged?: number } };
      return {
        icon: FileCode,
        color: 'text-tempo-accent',
        bg: 'bg-tempo-accent/10',
        title: 'Files changed',
        detail: `${fcPayload.diffStat?.filesChanged || 0} files`,
      };
    
    case 'git.commit_created':
      const commitPayload = payload as { message?: string };
      return {
        icon: GitCommit,
        color: 'text-tempo-info',
        bg: 'bg-tempo-info/10',
        title: 'Commit created',
        detail: commitPayload.message,
      };
    
    case 'fs.file_modified':
      const fsPayload = payload as { path?: string; changeType?: string };
      return {
        icon: FileCode,
        color: 'text-tempo-accent',
        bg: 'bg-tempo-accent/10',
        title: `File ${fsPayload.changeType}`,
        detail: fsPayload.path,
      };
    
    case 'process.command_executed':
      const cmdPayload = payload as { command?: string };
      return {
        icon: Terminal,
        color: 'text-tempo-purple',
        bg: 'bg-tempo-purple/10',
        title: 'Command executed',
        detail: cmdPayload.command,
      };
    
    case 'overlap.detected':
      const olPayload = payload as { overlap?: { description?: string } };
      return {
        icon: AlertTriangle,
        color: 'text-tempo-warning',
        bg: 'bg-tempo-warning/10',
        title: 'Overlap detected',
        detail: olPayload.overlap?.description,
      };
    
    case 'overlap.resolved':
      return {
        icon: CheckCircle,
        color: 'text-tempo-accent',
        bg: 'bg-tempo-accent/10',
        title: 'Overlap resolved',
        detail: undefined,
      };
    
    case 'integration.ready':
      return {
        icon: CheckCircle,
        color: 'text-tempo-info',
        bg: 'bg-tempo-info/10',
        title: 'Ready to integrate',
        detail: undefined,
      };
    
    case 'integration.completed':
      const intPayload = payload as { method?: string };
      return {
        icon: GitBranch,
        color: 'text-tempo-accent',
        bg: 'bg-tempo-accent/10',
        title: 'Integration completed',
        detail: intPayload.method,
      };
    
    default:
      return {
        icon: FileCode,
        color: 'text-tempo-text-dim',
        bg: 'bg-tempo-text-dim/10',
        title: event.type,
        detail: undefined,
      };
  }
}
