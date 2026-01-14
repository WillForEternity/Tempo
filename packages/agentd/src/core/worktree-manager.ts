// WorktreeManager - creates and manages git worktrees
// The foundation for isolated parallel work

import { simpleGit, type SimpleGit } from 'simple-git';
import { mkdir, rm, access, readdir } from 'fs/promises';
import { join, dirname, basename } from 'path';
import type { Worktree } from '@tempo/shared';

export interface CreateWorktreeOptions {
  /** Base branch to create from */
  baseBranch?: string;
  /** Custom branch name (auto-generated if not provided) */
  branchName?: string;
  /** Task name for naming */
  taskName: string;
  /** Force creation even if branch exists */
  force?: boolean;
}

export interface WorktreeResult {
  worktreePath: string;
  branch: string;
  baseBranch: string;
  baseCommit: string;
}

export class WorktreeManager {
  /**
   * Generate the worktrees folder path for a repository
   * Creates a sibling folder like ../<repo>-worktrees/
   */
  getWorktreesFolder(repoPath: string): string {
    const repoName = basename(repoPath);
    const parentDir = dirname(repoPath);
    return join(parentDir, `${repoName}-worktrees`);
  }

  /**
   * Generate a branch name for a task
   * Format: agent/<task>/<yyyymmdd-hhmm>
   */
  generateBranchName(taskName: string): string {
    const sanitized = taskName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .substring(0, 30);
    
    const now = new Date();
    const timestamp = now.toISOString()
      .replace(/[-:]/g, '')
      .replace('T', '-')
      .substring(0, 13);
    
    return `agent/${sanitized}/${timestamp}`;
  }

  /**
   * Generate a worktree directory name
   */
  generateWorktreeDirName(taskName: string): string {
    const sanitized = taskName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .substring(0, 30);
    
    const now = new Date();
    const timestamp = now.toISOString()
      .replace(/[-:]/g, '')
      .replace('T', '-')
      .substring(0, 13);
    
    return `${sanitized}-${timestamp}`;
  }

  /**
   * Create a new worktree for an agent
   */
  async createWorktree(repoPath: string, options: CreateWorktreeOptions): Promise<WorktreeResult> {
    const git = simpleGit(repoPath);

    // Ensure repo is valid
    const isRepo = await git.checkIsRepo();
    if (!isRepo) {
      throw new Error(
        [
          `Not a git repository: ${repoPath}`,
          ``,
          `Tempo is Git-native (worktrees/branches), so the target folder must be a git repo.`,
          `Fix:`,
          `  cd "${repoPath}"`,
          `  git init`,
          `  git add -A`,
          `  git commit -m "init"`,
          `  git branch -M main`,
          ``,
          `If git commit fails due to missing identity:`,
          `  git config --global user.name "Your Name"`,
          `  git config --global user.email "you@example.com"`,
        ].join('\n')
      );
    }

    // Get base branch
    const baseBranch = options.baseBranch || await this.getDefaultBranch(git);
    
    // Generate names
    const branchName = options.branchName || this.generateBranchName(options.taskName);
    const worktreeDirName = this.generateWorktreeDirName(options.taskName);
    
    // Create worktrees folder
    const worktreesFolder = this.getWorktreesFolder(repoPath);
    await mkdir(worktreesFolder, { recursive: true });
    
    const worktreePath = join(worktreesFolder, worktreeDirName);

    // Get the base commit
    const baseCommit = await git.revparse([baseBranch]);

    // Check if branch already exists
    const branches = await git.branch();
    const branchExists = branches.all.includes(branchName);

    if (branchExists && !options.force) {
      throw new Error(`Branch already exists: ${branchName}`);
    }

    // Create the worktree with a new branch
    if (branchExists) {
      // Use existing branch
      await git.raw(['worktree', 'add', worktreePath, branchName]);
    } else {
      // Create new branch
      await git.raw(['worktree', 'add', '-b', branchName, worktreePath, baseBranch]);
    }

    console.log(`[WorktreeManager] Created worktree: ${worktreePath} on branch ${branchName}`);

    return {
      worktreePath,
      branch: branchName,
      baseBranch,
      baseCommit: baseCommit.trim(),
    };
  }

  /**
   * Remove a worktree
   */
  async removeWorktree(repoPath: string, worktreePath: string, deleteBranch: boolean = false): Promise<void> {
    const git = simpleGit(repoPath);

    // Get branch name before removal
    let branchName: string | undefined;
    if (deleteBranch) {
      const worktreeGit = simpleGit(worktreePath);
      const status = await worktreeGit.status();
      branchName = status.current || undefined;
    }

    // Remove the worktree
    await git.raw(['worktree', 'remove', worktreePath, '--force']);
    
    // Optionally delete the branch
    if (deleteBranch && branchName) {
      try {
        await git.branch(['-D', branchName]);
        console.log(`[WorktreeManager] Deleted branch: ${branchName}`);
      } catch (error) {
        console.warn(`[WorktreeManager] Could not delete branch ${branchName}:`, error);
      }
    }

    console.log(`[WorktreeManager] Removed worktree: ${worktreePath}`);
  }

  /**
   * List all worktrees for a repository
   */
  async listWorktrees(repoPath: string): Promise<Worktree[]> {
    const git = simpleGit(repoPath);
    
    const output = await git.raw(['worktree', 'list', '--porcelain']);
    const worktrees: Worktree[] = [];
    
    let current: Partial<Worktree> = {};
    
    for (const line of output.split('\n')) {
      if (line.startsWith('worktree ')) {
        if (current.path) {
          worktrees.push(current as Worktree);
        }
        current = { path: line.substring(9), isMain: false, locked: false, prunable: false };
      } else if (line.startsWith('HEAD ')) {
        current.head = line.substring(5);
      } else if (line.startsWith('branch ')) {
        current.branch = line.substring(7).replace('refs/heads/', '');
      } else if (line === 'bare') {
        current.isMain = true;
      } else if (line === 'locked') {
        current.locked = true;
      } else if (line === 'prunable') {
        current.prunable = true;
      }
    }
    
    if (current.path) {
      worktrees.push(current as Worktree);
    }
    
    // Mark main worktree
    if (worktrees.length > 0) {
      worktrees[0].isMain = true;
    }
    
    return worktrees;
  }

  /**
   * Check if a path is a valid worktree
   */
  async isWorktree(path: string): Promise<boolean> {
    try {
      await access(join(path, '.git'));
      const git = simpleGit(path);
      return await git.checkIsRepo();
    } catch {
      return false;
    }
  }

  /**
   * Get the default branch (main/master)
   */
  private async getDefaultBranch(git: SimpleGit): Promise<string> {
    try {
      // Try to get from remote
      const remote = await git.remote(['show', 'origin']);
      if (remote) {
        const match = remote.match(/HEAD branch: (\S+)/);
        if (match) return match[1];
      }
    } catch {
      // Ignore remote errors
    }

    // Fall back to checking local branches
    const branches = await git.branch();
    if (branches.all.includes('main')) return 'main';
    if (branches.all.includes('master')) return 'master';
    
    // Use current branch as fallback
    return branches.current || 'main';
  }

  /**
   * Clean up stale worktrees
   */
  async pruneWorktrees(repoPath: string): Promise<void> {
    const git = simpleGit(repoPath);
    await git.raw(['worktree', 'prune']);
    console.log(`[WorktreeManager] Pruned stale worktrees for ${repoPath}`);
  }

  /**
   * Get all tempo worktrees folder contents
   */
  async getTempoWorktrees(repoPath: string): Promise<string[]> {
    const worktreesFolder = this.getWorktreesFolder(repoPath);
    try {
      const entries = await readdir(worktreesFolder);
      return entries.map(e => join(worktreesFolder, e));
    } catch {
      return [];
    }
  }
}
