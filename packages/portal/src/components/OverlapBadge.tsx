import { AlertTriangle, FileCode, Check } from 'lucide-react';
import { useStore } from '../store';
import type { Overlap } from '@tempo/shared';

interface OverlapBadgeProps {
  overlap: Overlap;
}

export function OverlapBadge({ overlap }: OverlapBadgeProps) {
  const { acknowledgeOverlap, sessions } = useStore();
  
  // Find session names
  const session1 = sessions.find(s => s.id === overlap.sessions[0]);
  const session2 = sessions.find(s => s.id === overlap.sessions[1]);

  const severityColors = {
    info: 'border-tempo-info bg-tempo-info/5',
    warning: 'border-tempo-warning bg-tempo-warning/5',
    critical: 'border-tempo-error bg-tempo-error/5',
  };

  const severityIcons = {
    info: 'text-tempo-info',
    warning: 'text-tempo-warning',
    critical: 'text-tempo-error',
  };

  return (
    <div className={`p-3 rounded-lg border ${severityColors[overlap.severity]}`}>
      <div className="flex items-start gap-3">
        <AlertTriangle className={`w-4 h-4 mt-0.5 flex-shrink-0 ${severityIcons[overlap.severity]}`} />
        
        <div className="flex-1 min-w-0">
          <p className="text-sm text-tempo-text">
            {overlap.description}
          </p>
          
          {/* Sessions involved */}
          <div className="flex items-center gap-2 mt-1 text-xs text-tempo-text-dim">
            <span>{session1?.name || overlap.sessions[0]}</span>
            <span>↔</span>
            <span>{session2?.name || overlap.sessions[1]}</span>
          </div>

          {/* Files */}
          <div className="mt-2 space-y-1">
            {overlap.paths.slice(0, 3).map(path => (
              <div key={path} className="flex items-center gap-1 text-xs text-tempo-text-dim">
                <FileCode className="w-3 h-3" />
                <span className="font-mono truncate">{path}</span>
              </div>
            ))}
            {overlap.paths.length > 3 && (
              <div className="text-xs text-tempo-text-dim">
                + {overlap.paths.length - 3} more files
              </div>
            )}
          </div>
        </div>

        {/* Acknowledge button */}
        {!overlap.acknowledged && (
          <button
            onClick={() => acknowledgeOverlap(overlap.id)}
            className="p-1.5 hover:bg-tempo-surface-2 rounded transition-colors flex-shrink-0"
            title="Acknowledge"
          >
            <Check className="w-4 h-4 text-tempo-text-dim" />
          </button>
        )}
        
        {overlap.acknowledged && (
          <span className="text-xs text-tempo-accent flex items-center gap-1">
            <Check className="w-3 h-3" />
            Acknowledged
          </span>
        )}
      </div>
    </div>
  );
}
