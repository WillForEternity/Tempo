// Git types - representing git state and operations

/**
 * File status from git status --porcelain
 */
export type GitFileStatus = 
  | 'added'
  | 'modified'
  | 'deleted'
  | 'renamed'
  | 'copied'
  | 'untracked'
  | 'ignored'
  | 'unmerged';

/**
 * A single file's git status
 */
export interface GitFileEntry {
  path: string;
  status: GitFileStatus;
  staged: boolean;
  /** Original path for renames/copies */
  originalPath?: string;
}

/**
 * Complete git status for a worktree
 */
export interface GitStatus {
  /** Current branch */
  branch: string;
  /** Upstream branch if tracking */
  upstream?: string;
  /** Commits ahead of upstream */
  ahead: number;
  /** Commits behind upstream */
  behind: number;
  /** List of file statuses */
  files: GitFileEntry[];
  /** Whether there are staged changes */
  hasStaged: boolean;
  /** Whether there are unstaged changes */
  hasUnstaged: boolean;
  /** Whether there are untracked files */
  hasUntracked: boolean;
  /** Whether there are merge conflicts */
  hasConflicts: boolean;
  /** Current HEAD commit hash */
  headCommit: string;
}

/**
 * Diff statistics
 */
export interface DiffStat {
  /** Total files changed */
  filesChanged: number;
  /** Total insertions */
  insertions: number;
  /** Total deletions */
  deletions: number;
  /** Per-file stats */
  files: DiffFileStat[];
}

/**
 * Per-file diff statistics
 */
export interface DiffFileStat {
  path: string;
  insertions: number;
  deletions: number;
  /** Binary files don't have line counts */
  binary: boolean;
}

/**
 * Worktree information
 */
export interface Worktree {
  /** Absolute path to worktree */
  path: string;
  /** Current HEAD commit */
  head: string;
  /** Branch name (if on a branch) */
  branch?: string;
  /** Whether this is the main worktree */
  isMain: boolean;
  /** Whether the worktree is locked */
  locked: boolean;
  /** Whether the worktree is prunable */
  prunable: boolean;
}

/**
 * Branch information
 */
export interface Branch {
  name: string;
  commit: string;
  upstream?: string;
  ahead: number;
  behind: number;
  isHead: boolean;
  lastCommitDate: string;
  lastCommitMessage: string;
}

/**
 * Commit information
 */
export interface Commit {
  hash: string;
  shortHash: string;
  message: string;
  author: string;
  authorEmail: string;
  date: string;
  parents: string[];
}

/**
 * Merge preview - what would happen if we merged
 */
export interface MergePreview {
  /** Source branch */
  source: string;
  /** Target branch */
  target: string;
  /** Commits that would be merged */
  commits: Commit[];
  /** Files that would change */
  diffStat: DiffStat;
  /** Whether there would be conflicts */
  hasConflicts: boolean;
  /** Conflicting files if any */
  conflictingFiles: string[];
  /** Whether this can be fast-forwarded */
  canFastForward: boolean;
}
