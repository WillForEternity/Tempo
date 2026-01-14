// FileWatcher - watches filesystem changes in worktrees
// Uses chokidar for efficient cross-platform file watching

import chokidar, { FSWatcher } from 'chokidar';
import { relative } from 'path';
import type { EventStore } from './event-store.js';

interface WatchedPath {
  sessionId: string;
  path: string;
  watcher: FSWatcher;
}

export class FileWatcher {
  private watched: Map<string, WatchedPath> = new Map();
  private events: EventStore;

  // Default ignore patterns
  private ignorePatterns = [
    '**/node_modules/**',
    '**/.git/**',
    '**/dist/**',
    '**/build/**',
    '**/.next/**',
    '**/.nuxt/**',
    '**/coverage/**',
    '**/*.log',
    '**/.DS_Store',
    '**/Thumbs.db',
  ];

  constructor(events: EventStore) {
    this.events = events;
  }

  /**
   * Start watching a worktree for filesystem changes
   */
  watch(sessionId: string, worktreePath: string): void {
    if (this.watched.has(sessionId)) {
      console.warn(`[FileWatcher] Already watching session ${sessionId}`);
      return;
    }

    const watcher = chokidar.watch(worktreePath, {
      ignored: this.ignorePatterns,
      persistent: true,
      ignoreInitial: true,
      awaitWriteFinish: {
        stabilityThreshold: 100,
        pollInterval: 50,
      },
    });

    watcher.on('add', (path) => this.onFileChange(sessionId, worktreePath, path, 'created'));
    watcher.on('change', (path) => this.onFileChange(sessionId, worktreePath, path, 'modified'));
    watcher.on('unlink', (path) => this.onFileChange(sessionId, worktreePath, path, 'deleted'));
    
    watcher.on('error', (error) => {
      console.error(`[FileWatcher] Error watching ${worktreePath}:`, error);
    });

    this.watched.set(sessionId, {
      sessionId,
      path: worktreePath,
      watcher,
    });

    console.log(`[FileWatcher] Started watching ${worktreePath} for session ${sessionId}`);
  }

  /**
   * Stop watching a worktree
   */
  async unwatch(sessionId: string): Promise<void> {
    const watched = this.watched.get(sessionId);
    if (watched) {
      await watched.watcher.close();
      this.watched.delete(sessionId);
      console.log(`[FileWatcher] Stopped watching session ${sessionId}`);
    }
  }

  /**
   * Stop all watchers
   */
  async stopAll(): Promise<void> {
    const promises = Array.from(this.watched.keys()).map(id => this.unwatch(id));
    await Promise.all(promises);
  }

  /**
   * Handle file change event
   */
  private onFileChange(
    sessionId: string,
    worktreePath: string,
    filePath: string,
    changeType: 'created' | 'modified' | 'deleted'
  ): void {
    const relativePath = relative(worktreePath, filePath);

    this.events.append({
      type: 'fs.file_modified',
      sessionId,
      payload: {
        path: relativePath,
        changeType,
      },
    });
  }

  /**
   * Add custom ignore patterns
   */
  addIgnorePattern(pattern: string): void {
    this.ignorePatterns.push(pattern);
  }

  /**
   * Get watched paths
   */
  getWatchedPaths(): string[] {
    return Array.from(this.watched.values()).map(w => w.path);
  }
}
