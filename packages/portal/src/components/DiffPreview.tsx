import { useState } from 'react';
import { ChevronDown, ChevronRight, FileCode, Plus, Minus } from 'lucide-react';
import type { DiffStat } from '@tempo/shared';

interface DiffPreviewProps {
  sessionId: string;
  diffStat: DiffStat | null;
}

export function DiffPreview({ sessionId, diffStat }: DiffPreviewProps) {
  const [expandedFiles, setExpandedFiles] = useState<Set<string>>(new Set());
  const [fileDiffs, setFileDiffs] = useState<Record<string, string>>({});

  const toggleFile = async (path: string) => {
    const newExpanded = new Set(expandedFiles);
    
    if (newExpanded.has(path)) {
      newExpanded.delete(path);
    } else {
      newExpanded.add(path);
      
      // Fetch diff if not cached
      if (!fileDiffs[path]) {
        try {
          const response = await fetch(`/api/sessions/${sessionId}/git/diff?path=${encodeURIComponent(path)}`);
          const data = await response.json();
          if (data.success) {
            setFileDiffs(prev => ({ ...prev, [path]: data.data.diff }));
          }
        } catch (error) {
          console.error('Failed to fetch diff:', error);
        }
      }
    }
    
    setExpandedFiles(newExpanded);
  };

  if (!diffStat || diffStat.filesChanged === 0) {
    return (
      <div className="text-sm text-tempo-text-dim text-center py-4 border border-tempo-border rounded-lg">
        No changes
      </div>
    );
  }

  return (
    <div className="border border-tempo-border rounded-lg overflow-hidden">
      {diffStat.files.map(file => (
        <div key={file.path} className="border-b border-tempo-border last:border-b-0">
          {/* File header */}
          <button
            onClick={() => toggleFile(file.path)}
            className="w-full flex items-center gap-2 px-3 py-2 hover:bg-tempo-surface-2 transition-colors text-left"
          >
            {expandedFiles.has(file.path) ? (
              <ChevronDown className="w-4 h-4 text-tempo-text-dim flex-shrink-0" />
            ) : (
              <ChevronRight className="w-4 h-4 text-tempo-text-dim flex-shrink-0" />
            )}
            <FileCode className="w-4 h-4 text-tempo-info flex-shrink-0" />
            <span className="font-mono text-sm text-tempo-text truncate flex-1">
              {file.path}
            </span>
            {!file.binary && (
              <span className="flex items-center gap-2 text-xs flex-shrink-0">
                <span className="flex items-center gap-0.5 text-tempo-accent">
                  <Plus className="w-3 h-3" />
                  {file.insertions}
                </span>
                <span className="flex items-center gap-0.5 text-tempo-error">
                  <Minus className="w-3 h-3" />
                  {file.deletions}
                </span>
              </span>
            )}
            {file.binary && (
              <span className="text-xs text-tempo-text-dim">Binary</span>
            )}
          </button>

          {/* Diff content */}
          {expandedFiles.has(file.path) && (
            <div className="bg-tempo-bg border-t border-tempo-border">
              {fileDiffs[file.path] ? (
                <DiffContent diff={fileDiffs[file.path]} />
              ) : (
                <div className="px-3 py-2 text-sm text-tempo-text-dim">
                  Loading...
                </div>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function DiffContent({ diff }: { diff: string }) {
  if (!diff.trim()) {
    return (
      <div className="px-3 py-2 text-sm text-tempo-text-dim">
        No changes to display
      </div>
    );
  }

  const lines = diff.split('\n').slice(0, 100); // Limit lines

  return (
    <div className="font-mono text-xs overflow-x-auto">
      {lines.map((line, index) => {
        let className = 'px-3 py-0.5 whitespace-pre ';
        
        if (line.startsWith('+') && !line.startsWith('+++')) {
          className += 'diff-add';
        } else if (line.startsWith('-') && !line.startsWith('---')) {
          className += 'diff-remove';
        } else if (line.startsWith('@@')) {
          className += 'text-tempo-info bg-tempo-info/5';
        } else {
          className += 'text-tempo-text-dim';
        }
        
        return (
          <div key={index} className={className}>
            {line || ' '}
          </div>
        );
      })}
      {diff.split('\n').length > 100 && (
        <div className="px-3 py-2 text-tempo-text-dim text-center border-t border-tempo-border">
          + {diff.split('\n').length - 100} more lines
        </div>
      )}
    </div>
  );
}
