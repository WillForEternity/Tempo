// IntegrationManager - handles the endgame of bringing work together
// Provides merge previews, integration commands, and readiness checks

import { simpleGit } from 'simple-git';
import type {
  IntegrationReadiness,
  IntegrationCheck,
  IntegrationPlan,
  IntegrationCommands,
  MergePreview,
  DiffStat,
  Commit,
  PROptions,
  Session,
} from '@tempo/shared';
import type { SessionRegistry } from './session-registry.js';
import type { GitWatcher } from './git-watcher.js';
import type { OverlapDetector } from './overlap-detector.js';

export class IntegrationManager {
  private sessions: SessionRegistry;
  private gitWatcher: GitWatcher;
  private overlapDetector: OverlapDetector;

  constructor(
    sessions: SessionRegistry,
    gitWatcher: GitWatcher,
    overlapDetector: OverlapDetector
  ) {
    this.sessions = sessions;
    this.gitWatcher = gitWatcher;
    this.overlapDetector = overlapDetector;
  }

  /**
   * Check integration readiness for a session
   */
  async checkReadiness(sessionId: string): Promise<IntegrationReadiness> {
    const session = this.sessions.getSession(sessionId);
    if (!session) {
      throw new Error('Session not found');
    }

    const checks: IntegrationCheck[] = [];
    const blockers: string[] = [];
    const warnings: string[] = [];

    // Check 1: Clean worktree
    const gitStatus = await this.gitWatcher.getStatus(sessionId);
    const isClean = gitStatus && !gitStatus.hasStaged && !gitStatus.hasUnstaged && !gitStatus.hasUntracked;
    checks.push({
      name: 'clean_worktree',
      status: isClean ? 'passed' : 'failed',
      description: 'Working tree is clean',
      required: true,
    });
    if (!isClean) {
      blockers.push('Working tree has uncommitted changes');
    }

    // Check 2: No conflicts
    const hasConflicts = gitStatus?.hasConflicts || false;
    checks.push({
      name: 'no_conflicts',
      status: hasConflicts ? 'failed' : 'passed',
      description: 'No merge conflicts',
      required: true,
    });
    if (hasConflicts) {
      blockers.push('Merge conflicts need to be resolved');
    }

    // Check 3: Not too far behind
    const behind = gitStatus?.behind || 0;
    checks.push({
      name: 'not_too_behind',
      status: behind > 10 ? 'failed' : behind > 0 ? 'passed' : 'passed',
      description: `${behind} commits behind upstream`,
      required: false,
    });
    if (behind > 10) {
      warnings.push(`Branch is ${behind} commits behind - consider rebasing`);
    }

    // Check 4: No unresolved overlaps
    const overlaps = this.overlapDetector.getSessionOverlaps(sessionId);
    const unresolvedOverlaps = overlaps.filter(o => !o.acknowledged);
    checks.push({
      name: 'no_unresolved_overlaps',
      status: unresolvedOverlaps.length === 0 ? 'passed' : 'failed',
      description: 'No unresolved overlaps with other sessions',
      required: false,
    });
    if (unresolvedOverlaps.length > 0) {
      warnings.push(`${unresolvedOverlaps.length} unresolved overlap(s) with other sessions`);
    }

    // Overall readiness
    const requiredChecksFailed = checks.filter(c => c.required && c.status === 'failed').length;
    const isReady = requiredChecksFailed === 0;

    return {
      sessionId,
      branch: session.workspace.branch,
      isReady,
      checks,
      blockers,
      warnings,
    };
  }

  /**
   * Create an integration plan
   */
  async createPlan(
    sessionId: string,
    targetBranch: string,
    method: 'merge' | 'squash' | 'rebase' | 'cherry-pick' = 'merge'
  ): Promise<IntegrationPlan> {
    const session = this.sessions.getSession(sessionId);
    if (!session) {
      throw new Error('Session not found');
    }

    const git = simpleGit(session.workspace.worktreePath);
    
    // Get merge preview
    const preview = await this.getMergePreview(session, targetBranch);
    
    // Get commits
    const commits = await this.getCommits(session, targetBranch);
    
    // Get diff stat
    const diffStat = await this.gitWatcher.getDiffStat(sessionId) || {
      filesChanged: 0,
      insertions: 0,
      deletions: 0,
      files: [],
    };

    // Calculate risk
    const riskFactors: string[] = [];
    let risk: 'low' | 'medium' | 'high' = 'low';

    if (preview.hasConflicts) {
      risk = 'high';
      riskFactors.push('Merge will have conflicts');
    }

    if (commits.length > 20) {
      risk = risk === 'low' ? 'medium' : risk;
      riskFactors.push('Large number of commits');
    }

    if (diffStat.filesChanged > 50) {
      risk = risk === 'low' ? 'medium' : risk;
      riskFactors.push('Large number of files changed');
    }

    const overlaps = this.overlapDetector.getSessionOverlaps(sessionId);
    if (overlaps.some(o => o.severity === 'critical')) {
      risk = 'high';
      riskFactors.push('Critical overlaps detected');
    }

    return {
      sessionId,
      source: session.workspace.branch,
      target: targetBranch,
      method,
      preview,
      commits,
      diffStat,
      risk,
      riskFactors,
    };
  }

  /**
   * Get merge preview
   */
  async getMergePreview(session: Session, targetBranch: string): Promise<MergePreview> {
    const git = simpleGit(session.workspace.worktreePath);

    // Get commits that would be merged
    const logOutput = await git.log({
      from: targetBranch,
      to: session.workspace.branch,
    });

    const commits: Commit[] = (logOutput.all as unknown as Array<{
      hash: string;
      message: string;
      author_name: string;
      author_email: string;
      date: string;
    }>).map((c) => ({
      hash: c.hash,
      shortHash: c.hash.substring(0, 7),
      message: c.message,
      author: c.author_name,
      authorEmail: c.author_email,
      date: c.date,
      parents: [], // Would need additional parsing
    }));

    // Get diff stat
    const diffStat = await this.gitWatcher.getDiffStat(session.identity.id) || {
      filesChanged: 0,
      insertions: 0,
      deletions: 0,
      files: [],
    };

    // Check for conflicts (dry run)
    let hasConflicts = false;
    let conflictingFiles: string[] = [];
    
    try {
      // Try to merge without committing
      await git.raw(['merge', '--no-commit', '--no-ff', targetBranch]);
      // Abort the merge
      await git.raw(['merge', '--abort']);
    } catch (error) {
      hasConflicts = true;
      // Get conflicting files
      const status = await git.status();
      conflictingFiles = status.conflicted;
      // Try to abort
      try {
        await git.raw(['merge', '--abort']);
      } catch {
        // Ignore abort errors
      }
    }

    // Check if can fast-forward
    const canFastForward = commits.length === 0 || 
      (await git.raw(['merge-base', '--is-ancestor', targetBranch, session.workspace.branch]).catch(() => 'no')) === '';

    return {
      source: session.workspace.branch,
      target: targetBranch,
      commits,
      diffStat,
      hasConflicts,
      conflictingFiles,
      canFastForward,
    };
  }

  /**
   * Get commits for a session relative to target branch
   */
  async getCommits(session: Session, targetBranch: string): Promise<Commit[]> {
    const git = simpleGit(session.workspace.worktreePath);

    const logOutput = await git.log({
      from: targetBranch,
      to: session.workspace.branch,
    });

    return (logOutput.all as unknown as Array<{
      hash: string;
      message: string;
      author_name: string;
      author_email: string;
      date: string;
    }>).map((c) => ({
      hash: c.hash,
      shortHash: c.hash.substring(0, 7),
      message: c.message,
      author: c.author_name,
      authorEmail: c.author_email,
      date: c.date,
      parents: [],
    }));
  }

  /**
   * Generate integration commands for manual execution
   */
  getIntegrationCommands(
    session: Session,
    targetBranch: string,
    method: 'merge' | 'squash' | 'rebase' | 'cherry-pick'
  ): IntegrationCommands {
    const commands: string[] = [];
    const explanations: string[] = [];
    const warnings: string[] = [];

    const branch = session.workspace.branch;

    switch (method) {
      case 'merge':
        commands.push(`git checkout ${targetBranch}`);
        explanations.push(`Switch to target branch ${targetBranch}`);
        
        commands.push(`git pull origin ${targetBranch}`);
        explanations.push('Ensure target branch is up to date');
        
        commands.push(`git merge ${branch}`);
        explanations.push(`Merge ${branch} into ${targetBranch}`);
        
        commands.push(`git push origin ${targetBranch}`);
        explanations.push('Push the merged changes');
        break;

      case 'squash':
        commands.push(`git checkout ${targetBranch}`);
        explanations.push(`Switch to target branch ${targetBranch}`);
        
        commands.push(`git pull origin ${targetBranch}`);
        explanations.push('Ensure target branch is up to date');
        
        commands.push(`git merge --squash ${branch}`);
        explanations.push(`Squash all commits from ${branch}`);
        
        commands.push(`git commit -m "Merge ${branch} (squashed)"`);
        explanations.push('Create a single commit with all changes');
        
        commands.push(`git push origin ${targetBranch}`);
        explanations.push('Push the squashed commit');
        break;

      case 'rebase':
        warnings.push('Rebasing rewrites history - use with caution on shared branches');
        
        commands.push(`git checkout ${branch}`);
        explanations.push(`Switch to feature branch ${branch}`);
        
        commands.push(`git fetch origin ${targetBranch}`);
        explanations.push('Fetch latest changes from target');
        
        commands.push(`git rebase origin/${targetBranch}`);
        explanations.push(`Rebase onto ${targetBranch}`);
        
        commands.push(`git checkout ${targetBranch}`);
        explanations.push('Switch to target branch');
        
        commands.push(`git merge ${branch}`);
        explanations.push('Fast-forward merge the rebased branch');
        
        commands.push(`git push origin ${targetBranch}`);
        explanations.push('Push the changes');
        break;

      case 'cherry-pick':
        warnings.push('Cherry-pick copies commits - original branch history is preserved');
        
        commands.push(`git checkout ${targetBranch}`);
        explanations.push(`Switch to target branch ${targetBranch}`);
        
        commands.push(`git cherry-pick ${branch}~N..${branch}`);
        explanations.push(`Cherry-pick commits from ${branch} (replace N with number of commits)`);
        
        commands.push(`git push origin ${targetBranch}`);
        explanations.push('Push the cherry-picked commits');
        break;
    }

    return {
      commands,
      explanations,
      safe: method === 'merge' || method === 'squash',
      warnings,
    };
  }

  /**
   * Generate PR creation commands
   */
  getPRCommands(session: Session, options: PROptions): IntegrationCommands {
    const commands: string[] = [];
    const explanations: string[] = [];

    // Ensure branch is pushed
    commands.push(`git push -u origin ${options.headBranch}`);
    explanations.push('Push feature branch to remote');

    // Generate gh CLI command if available
    let ghCommand = `gh pr create --base ${options.baseBranch} --head ${options.headBranch}`;
    ghCommand += ` --title "${options.title.replace(/"/g, '\\"')}"`;
    ghCommand += ` --body "${options.body.replace(/"/g, '\\"')}"`;
    
    if (options.draft) {
      ghCommand += ' --draft';
    }
    
    if (options.labels && options.labels.length > 0) {
      ghCommand += ` --label "${options.labels.join(',')}"`;
    }

    commands.push(ghCommand);
    explanations.push('Create pull request using GitHub CLI');

    return {
      commands,
      explanations,
      safe: true,
      warnings: ['Requires GitHub CLI (gh) to be installed and authenticated'],
    };
  }
}
