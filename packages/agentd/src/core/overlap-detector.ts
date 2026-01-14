// OverlapDetector - detects concurrent modifications across sessions
// The key to preventing merge chaos

import { minimatch } from 'minimatch';
import { nanoid } from 'nanoid';
import { DEFAULT_SPECIAL_FILES } from '@tempo/shared';
import type {
  Overlap,
  OverlapType,
  OverlapSeverity,
  SpecialFile,
  OverlapConfig,
} from '@tempo/shared';
import type { SessionRegistry } from './session-registry.js';
import type { EventStore } from './event-store.js';

// Re-export for convenience
export { DEFAULT_SPECIAL_FILES } from '@tempo/shared';

interface TrackedFile {
  path: string;
  sessionId: string;
  modifiedAt: string;
}

export class OverlapDetector {
  private sessions: SessionRegistry;
  private events: EventStore;
  private trackedFiles: Map<string, TrackedFile[]> = new Map(); // path -> sessions that touched it
  private overlaps: Map<string, Overlap> = new Map();
  private config: OverlapConfig;
  private specialFiles: SpecialFile[];

  constructor(sessions: SessionRegistry, events: EventStore, config?: Partial<OverlapConfig>) {
    this.sessions = sessions;
    this.events = events;
    
    // Default config
    this.config = {
      specialFiles: config?.specialFiles || [],
      includeDefaults: config?.includeDefaults !== false,
      notifySeverity: config?.notifySeverity || 'warning',
      ignorePaths: config?.ignorePaths || ['node_modules', '.git', 'dist', 'build'],
    };

    // Build special files list
    this.specialFiles = this.config.includeDefaults
      ? [...(DEFAULT_SPECIAL_FILES as unknown as SpecialFile[]), ...this.config.specialFiles]
      : this.config.specialFiles;

    // Listen to file change events
    this.events.on('event', (event) => {
      if (event.type === 'fs.file_modified' || event.type === 'git.files_changed') {
        this.processEvent(event);
      }
    });
  }

  /**
   * Process an event for potential overlaps
   */
  private processEvent(event: { type: string; sessionId: string; payload: unknown }): void {
    if (event.type === 'fs.file_modified') {
      const payload = event.payload as { path: string };
      this.trackFile(event.sessionId, payload.path);
    } else if (event.type === 'git.files_changed') {
      const payload = event.payload as { status: { files: Array<{ path: string }> } };
      for (const file of payload.status.files) {
        this.trackFile(event.sessionId, file.path);
      }
    }
  }

  /**
   * Track a file modification
   */
  private trackFile(sessionId: string, path: string): void {
    // Check if path should be ignored
    if (this.shouldIgnore(path)) return;

    const now = new Date().toISOString();
    
    // Get or create tracking for this path
    let tracked = this.trackedFiles.get(path);
    if (!tracked) {
      tracked = [];
      this.trackedFiles.set(path, tracked);
    }

    // Check if this session already tracks this file
    const existing = tracked.find(t => t.sessionId === sessionId);
    if (existing) {
      existing.modifiedAt = now;
    } else {
      tracked.push({ path, sessionId, modifiedAt: now });
    }

    // Check for overlaps
    this.checkOverlaps(path, tracked);
  }

  /**
   * Check for overlaps on a specific path
   */
  private checkOverlaps(path: string, tracked: TrackedFile[]): void {
    // Need at least 2 sessions to have an overlap
    if (tracked.length < 2) return;

    // Get active sessions only
    const activeSessions = tracked.filter(t => {
      const session = this.sessions.getSession(t.sessionId);
      return session && session.status !== 'stopped';
    });

    if (activeSessions.length < 2) return;

    // Create overlap for each pair
    for (let i = 0; i < activeSessions.length; i++) {
      for (let j = i + 1; j < activeSessions.length; j++) {
        const session1 = activeSessions[i];
        const session2 = activeSessions[j];
        
        this.createOrUpdateOverlap(path, session1.sessionId, session2.sessionId);
      }
    }
  }

  /**
   * Create or update an overlap
   */
  private createOrUpdateOverlap(path: string, session1: string, session2: string): void {
    // Normalize session order for consistent ID
    const [s1, s2] = [session1, session2].sort();
    
    // Find existing overlap between these sessions
    const existingOverlap = Array.from(this.overlaps.values()).find(
      o => o.sessions[0] === s1 && o.sessions[1] === s2 && !o.resolution
    );

    if (existingOverlap) {
      // Add path to existing overlap if not already there
      if (!existingOverlap.paths.includes(path)) {
        existingOverlap.paths.push(path);
        
        // Update severity based on new path
        const pathSeverity = this.getPathSeverity(path);
        if (this.compareSeverity(pathSeverity, existingOverlap.severity) > 0) {
          existingOverlap.severity = pathSeverity;
        }
        
        existingOverlap.description = this.generateDescription(existingOverlap);
      }
    } else {
      // Create new overlap
      const type = this.getOverlapType(path);
      const severity = this.getPathSeverity(path);
      
      const overlap: Overlap = {
        id: nanoid(),
        type,
        severity,
        sessions: [s1, s2],
        paths: [path],
        detectedAt: new Date().toISOString(),
        description: '',
        acknowledged: false,
      };
      
      overlap.description = this.generateDescription(overlap);
      
      this.overlaps.set(overlap.id, overlap);
      
      // Emit event
    this.events.append({
        type: 'overlap.detected',
        sessionId: s1, // Attribute to first session
        payload: { overlap },
      });

      console.log(`[OverlapDetector] Detected ${severity} overlap: ${overlap.description}`);
    }
  }

  /**
   * Get overlap type for a path
   */
  private getOverlapType(path: string): OverlapType {
    const special = this.findSpecialFile(path);
    if (special) {
      switch (special.category) {
        case 'lockfile': return 'dependency_conflict';
        case 'migration': return 'migration_conflict';
        case 'schema': return 'schema_conflict';
        default: return 'special_file';
      }
    }
    return 'same_file';
  }

  /**
   * Get severity for a path
   */
  private getPathSeverity(path: string): OverlapSeverity {
    const special = this.findSpecialFile(path);
    return special?.severity || 'warning';
  }

  /**
   * Find matching special file config
   */
  private findSpecialFile(path: string): SpecialFile | undefined {
    return this.specialFiles.find(sf => minimatch(path, sf.pattern));
  }

  /**
   * Compare severities (returns positive if a > b)
   */
  private compareSeverity(a: OverlapSeverity, b: OverlapSeverity): number {
    const order: Record<OverlapSeverity, number> = { info: 0, warning: 1, critical: 2 };
    return order[a] - order[b];
  }

  /**
   * Generate human-readable description
   */
  private generateDescription(overlap: Overlap): string {
    const session1 = this.sessions.getSession(overlap.sessions[0]);
    const session2 = this.sessions.getSession(overlap.sessions[1]);
    
    const name1 = session1?.identity.name || overlap.sessions[0];
    const name2 = session2?.identity.name || overlap.sessions[1];
    
    if (overlap.paths.length === 1) {
      return `${name1} and ${name2} both modified ${overlap.paths[0]}`;
    } else {
      return `${name1} and ${name2} both modified ${overlap.paths.length} files`;
    }
  }

  /**
   * Check if path should be ignored
   */
  private shouldIgnore(path: string): boolean {
    return this.config.ignorePaths.some(ignore => path.includes(ignore));
  }

  /**
   * Get all overlaps
   */
  getOverlaps(filter?: { sessionId?: string; severity?: OverlapSeverity; acknowledged?: boolean }): Overlap[] {
    let overlaps = Array.from(this.overlaps.values());
    
    if (filter?.sessionId) {
      overlaps = overlaps.filter(o => o.sessions.includes(filter.sessionId!));
    }
    
    if (filter?.severity) {
      overlaps = overlaps.filter(o => this.compareSeverity(o.severity, filter.severity!) >= 0);
    }
    
    if (filter?.acknowledged !== undefined) {
      overlaps = overlaps.filter(o => o.acknowledged === filter.acknowledged);
    }
    
    return overlaps;
  }

  /**
   * Get overlaps for a specific session
   */
  getSessionOverlaps(sessionId: string): Overlap[] {
    return this.getOverlaps({ sessionId });
  }

  /**
   * Acknowledge an overlap
   */
  acknowledgeOverlap(overlapId: string, resolution?: Overlap['resolution']): boolean {
    const overlap = this.overlaps.get(overlapId);
    if (!overlap) return false;
    
    overlap.acknowledged = true;
    if (resolution) {
      overlap.resolution = resolution;
      
      // Emit resolution event
      this.events.append({
        type: 'overlap.resolved',
        sessionId: overlap.sessions[0],
        payload: {
          overlapId,
          resolution: resolution.type,
        },
      });
    }
    
    return true;
  }

  /**
   * Clear overlaps for a stopped session
   */
  clearSessionOverlaps(sessionId: string): void {
    for (const [id, overlap] of this.overlaps) {
      if (overlap.sessions.includes(sessionId)) {
        this.overlaps.delete(id);
      }
    }
    
    // Clear tracked files for this session
    for (const [path, tracked] of this.trackedFiles) {
      const filtered = tracked.filter(t => t.sessionId !== sessionId);
      if (filtered.length === 0) {
        this.trackedFiles.delete(path);
      } else {
        this.trackedFiles.set(path, filtered);
      }
    }
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<OverlapConfig>): void {
    this.config = { ...this.config, ...config };
    this.specialFiles = this.config.includeDefaults
      ? [...(DEFAULT_SPECIAL_FILES as unknown as SpecialFile[]), ...this.config.specialFiles]
      : this.config.specialFiles;
  }
}
