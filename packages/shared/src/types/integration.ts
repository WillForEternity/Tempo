// Integration types - the endgame where work comes together

import type { DiffStat, MergePreview, Commit } from './git.js';

/**
 * Integration readiness - signals that determine if work can be merged
 */
export interface IntegrationReadiness {
  /** Session ID */
  sessionId: string;
  /** Branch being integrated */
  branch: string;
  /** Overall ready status */
  isReady: boolean;
  /** Individual checks */
  checks: IntegrationCheck[];
  /** Blocking issues */
  blockers: string[];
  /** Warnings that don't block */
  warnings: string[];
}

/**
 * Individual integration check
 */
export interface IntegrationCheck {
  name: string;
  status: 'passed' | 'failed' | 'skipped' | 'unknown';
  description: string;
  /** Whether this check blocks integration */
  required: boolean;
}

/**
 * Standard integration checks
 */
export const INTEGRATION_CHECKS = {
  CLEAN_WORKTREE: 'clean_worktree',
  TESTS_PASSING: 'tests_passing',
  NO_CONFLICTS: 'no_conflicts',
  NOT_TOO_BEHIND: 'not_too_behind',
  NO_UNRESOLVED_OVERLAPS: 'no_unresolved_overlaps',
  LINT_PASSING: 'lint_passing',
  BUILD_PASSING: 'build_passing',
} as const;

/**
 * Integration target - where to merge
 */
export interface IntegrationTarget {
  /** Target branch name */
  branch: string;
  /** Whether this is the main/trunk branch */
  isMain: boolean;
  /** Current HEAD of target */
  headCommit: string;
}

/**
 * Integration method
 */
export type IntegrationMethod = 'merge' | 'squash' | 'rebase' | 'cherry-pick';

/**
 * Integration plan - how to bring work together
 */
export interface IntegrationPlan {
  /** Session being integrated */
  sessionId: string;
  /** Source branch */
  source: string;
  /** Target branch */
  target: string;
  /** Method to use */
  method: IntegrationMethod;
  /** Preview of what will happen */
  preview: MergePreview;
  /** Commits to include */
  commits: Commit[];
  /** Diff summary */
  diffStat: DiffStat;
  /** Estimated risk level */
  risk: 'low' | 'medium' | 'high';
  /** Risk factors */
  riskFactors: string[];
}

/**
 * Integration result
 */
export interface IntegrationResult {
  success: boolean;
  /** Resulting commit hash */
  commitHash?: string;
  /** Error message if failed */
  error?: string;
  /** Method used */
  method: IntegrationMethod;
  /** Branch that was merged */
  source: string;
  /** Branch merged into */
  target: string;
  /** Timestamp */
  completedAt: string;
}

/**
 * Integration queue - ordered list of pending integrations
 */
export interface IntegrationQueue {
  /** Pending integrations in order */
  pending: IntegrationQueueItem[];
  /** Currently integrating */
  current?: IntegrationQueueItem;
  /** Recently completed */
  completed: IntegrationQueueItem[];
}

/**
 * Item in the integration queue
 */
export interface IntegrationQueueItem {
  sessionId: string;
  branch: string;
  addedAt: string;
  priority: number;
  status: 'pending' | 'integrating' | 'completed' | 'failed' | 'blocked';
  reason?: string;
}

/**
 * Integrator role - a designated session for bringing work together
 */
export interface IntegratorRole {
  /** Session ID of the integrator */
  sessionId: string;
  /** Sessions this integrator is responsible for */
  managedSessions: string[];
  /** Target branch */
  targetBranch: string;
  /** Integration strategy */
  strategy: 'sequential' | 'opportunistic' | 'batched';
}

/**
 * PR generation options
 */
export interface PROptions {
  title: string;
  body: string;
  baseBranch: string;
  headBranch: string;
  draft: boolean;
  labels?: string[];
  reviewers?: string[];
}

/**
 * Git commands for manual integration
 */
export interface IntegrationCommands {
  /** Commands to run for integration */
  commands: string[];
  /** Explanation of what each does */
  explanations: string[];
  /** Whether these are safe to run */
  safe: boolean;
  /** Warnings about potential issues */
  warnings: string[];
}
