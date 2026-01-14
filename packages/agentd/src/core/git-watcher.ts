// GitWatcher - monitors git state for all worktrees
// Polls git status and diffs on a short interval

import { simpleGit, type SimpleGit } from 'simple-git';
import type { GitStatus, GitFileEntry, DiffStat, DiffFileStat, GitFileStatus } from '@tempo/shared';
import type { EventStore } from './event-store.js';

interface WatchedWorktree {
  sessionId: string;
  path: string;
  git: SimpleGit;
  lastStatus: GitStatus | null;
  intervalId: NodeJS.Timeout | null;
}

export class GitWatcher {
  private watched: Map<string, WatchedWorktree> = new Map();
  private events: EventStore;
  private pollIntervalMs: number;

  constructor(events: EventStore, pollIntervalMs: number = 2000) {
    this.events = events;
    this.pollIntervalMs = pollIntervalMs;
  }

  /**
   * Start watching a worktree for git changes
   */
  watch(sessionId: string, worktreePath: string): void {
    if (this.watched.has(sessionId)) {
      console.warn(`[GitWatcher] Already watching session ${sessionId}`);
      return;
    }

    const git = simpleGit(worktreePath);
    const watched: WatchedWorktree = {
      sessionId,
      path: worktreePath,
      git,
      lastStatus: null,
      intervalId: null,
    };

    // Start polling
    watched.intervalId = setInterval(async () => {
      await this.poll(watched);
    }, this.pollIntervalMs);

    // Do initial poll immediately
    this.poll(watched);

    this.watched.set(sessionId, watched);
    console.log(`[GitWatcher] Started watching ${worktreePath} for session ${sessionId}`);
  }

  /**
   * Stop watching a worktree
   */
  unwatch(sessionId: string): void {
    const watched = this.watched.get(sessionId);
    if (watched) {
      if (watched.intervalId) {
        clearInterval(watched.intervalId);
      }
      this.watched.delete(sessionId);
      console.log(`[GitWatcher] Stopped watching session ${sessionId}`);
    }
  }

  /**
   * Stop all watchers
   */
  stopAll(): void {
    for (const [sessionId] of this.watched) {
      this.unwatch(sessionId);
    }
  }

  /**
   * Get list of watched repos
   */
  getWatchedRepos(): string[] {
    return Array.from(this.watched.values()).map(w => w.path);
  }

  /**
   * Get current git status for a session
   */
  async getStatus(sessionId: string): Promise<GitStatus | null> {
    const watched = this.watched.get(sessionId);
    if (!watched) return null;

    return this.fetchStatus(watched.git);
  }

  /**
   * Get diff stat for a session
   */
  async getDiffStat(sessionId: string): Promise<DiffStat | null> {
    const watched = this.watched.get(sessionId);
    if (!watched) return null;

    return this.fetchDiffStat(watched.git);
  }

  /**
   * Get full diff content for a session
   */
  async getDiff(sessionId: string, path?: string): Promise<string> {
    const watched = this.watched.get(sessionId);
    if (!watched) return '';

    const args = ['--color=never'];
    if (path) {
      args.push('--', path);
    }

    return watched.git.diff(args);
  }

  /**
   * Poll for changes
   */
  private async poll(watched: WatchedWorktree): Promise<void> {
    try {
      const status = await this.fetchStatus(watched.git);
      const diffStat = await this.fetchDiffStat(watched.git);

      // Check if anything changed
      const hasChanges = this.hasStatusChanged(watched.lastStatus, status);

      if (hasChanges) {
        watched.lastStatus = status;

        // Emit event
        this.events.append({
          type: 'git.files_changed',
          sessionId: watched.sessionId,
          payload: {
            status,
            diffStat,
          },
        });
      }
    } catch (error) {
      console.error(`[GitWatcher] Error polling ${watched.path}:`, error);
    }
  }

  /**
   * Fetch git status
   */
  private async fetchStatus(git: SimpleGit): Promise<GitStatus> {
    const status = await git.status();
    const headCommit = await git.revparse(['HEAD']).catch(() => 'unknown');

    const files: GitFileEntry[] = [];

    // Process staged files
    for (const file of status.staged) {
      files.push(this.toFileEntry(file, 'modified', true));
    }

    // Process created (staged new files)
    for (const file of status.created) {
      files.push(this.toFileEntry(file, 'added', true));
    }

    // Process deleted (staged deletions)
    for (const file of status.deleted) {
      files.push(this.toFileEntry(file, 'deleted', true));
    }

    // Process renamed
    for (const file of status.renamed) {
      files.push({
        path: file.to,
        status: 'renamed',
        staged: true,
        originalPath: file.from,
      });
    }

    // Process modified (unstaged)
    for (const file of status.modified) {
      // Only add if not already in staged
      if (!files.find(f => f.path === file)) {
        files.push(this.toFileEntry(file, 'modified', false));
      }
    }

    // Process not added (untracked)
    for (const file of status.not_added) {
      files.push(this.toFileEntry(file, 'untracked', false));
    }

    // Process conflicted
    for (const file of status.conflicted) {
      files.push(this.toFileEntry(file, 'unmerged', false));
    }

    return {
      branch: status.current || 'HEAD',
      upstream: status.tracking || undefined,
      ahead: status.ahead,
      behind: status.behind,
      files,
      hasStaged: status.staged.length > 0 || status.created.length > 0 || status.deleted.length > 0,
      hasUnstaged: status.modified.length > 0,
      hasUntracked: status.not_added.length > 0,
      hasConflicts: status.conflicted.length > 0,
      headCommit: headCommit.trim(),
    };
  }

  /**
   * Fetch diff statistics
   */
  private async fetchDiffStat(git: SimpleGit): Promise<DiffStat> {
    try {
      // Get diff stat for staged + unstaged
      const statOutput = await git.diff(['--stat', '--numstat']);
      
      const files: DiffFileStat[] = [];
      let totalInsertions = 0;
      let totalDeletions = 0;

      // Parse numstat output (insertions\tdeletions\tfilename)
      const lines = statOutput.split('\n').filter(l => l.trim());
      for (const line of lines) {
        const match = line.match(/^(\d+|-)\t(\d+|-)\t(.+)$/);
        if (match) {
          const insertions = match[1] === '-' ? 0 : parseInt(match[1], 10);
          const deletions = match[2] === '-' ? 0 : parseInt(match[2], 10);
          const binary = match[1] === '-' && match[2] === '-';
          
          files.push({
            path: match[3],
            insertions,
            deletions,
            binary,
          });

          totalInsertions += insertions;
          totalDeletions += deletions;
        }
      }

      return {
        filesChanged: files.length,
        insertions: totalInsertions,
        deletions: totalDeletions,
        files,
      };
    } catch {
      return {
        filesChanged: 0,
        insertions: 0,
        deletions: 0,
        files: [],
      };
    }
  }

  /**
   * Check if status has changed
   */
  private hasStatusChanged(old: GitStatus | null, current: GitStatus): boolean {
    if (!old) return true;

    // Quick checks
    if (old.files.length !== current.files.length) return true;
    if (old.ahead !== current.ahead || old.behind !== current.behind) return true;
    if (old.headCommit !== current.headCommit) return true;

    // Deep check on files
    const oldPaths = new Set(old.files.map(f => `${f.path}:${f.status}:${f.staged}`));
    for (const file of current.files) {
      if (!oldPaths.has(`${file.path}:${file.status}:${file.staged}`)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Convert file to GitFileEntry
   */
  private toFileEntry(path: string, status: GitFileStatus, staged: boolean): GitFileEntry {
    return { path, status, staged };
  }
}
