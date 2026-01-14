// Orchestration types - the intelligence layer
// Turns human intent into workspace topology and task decomposition

/**
 * User intent - the starting point
 */
export interface UserIntent {
  /** Natural language description of the goal */
  goal: string;
  /** Constraints or preferences */
  constraints?: string[];
  /** Preferred parallelism level */
  parallelism?: 'sequential' | 'parallel' | 'auto';
  /** Base branch to work from */
  baseBranch?: string;
  /** Repository path */
  repoPath: string;
}

/**
 * Task definition - a unit of work for an agent
 */
export interface Task {
  /** Unique ID */
  id: string;
  /** Human-readable name */
  name: string;
  /** Detailed description */
  description: string;
  /** Dependencies on other tasks */
  dependsOn: string[];
  /** Estimated complexity */
  complexity: 'trivial' | 'simple' | 'moderate' | 'complex';
  /** Files likely to be touched */
  likelyPaths?: string[];
  /** Tags for categorization */
  tags: string[];
}

/**
 * Workspace topology - how agents should be arranged
 */
export type WorkspaceTopology = 
  | { type: 'isolated'; reason: string }
  | { type: 'shared'; sharedWith: string[]; reason: string };

/**
 * Agent assignment - a task assigned to an agent
 */
export interface AgentAssignment {
  /** Task to execute */
  task: Task;
  /** Suggested agent name */
  agentName: string;
  /** Workspace topology */
  topology: WorkspaceTopology;
  /** Branch name */
  branch: string;
  /** Order in execution (for dependencies) */
  order: number;
}

/**
 * Integration strategy - how work will be merged back
 */
export type IntegrationStrategy =
  | { type: 'sequential'; order: string[]; reason: string }
  | { type: 'fan-in'; integrator: string; reason: string }
  | { type: 'trunk-based'; reason: string };

/**
 * Orchestration plan - the complete decomposition
 */
export interface OrchestrationPlan {
  /** Unique ID */
  id: string;
  /** Original intent */
  intent: UserIntent;
  /** When the plan was created */
  createdAt: string;
  /** Decomposed tasks */
  tasks: Task[];
  /** Agent assignments */
  assignments: AgentAssignment[];
  /** Integration strategy */
  integrationStrategy: IntegrationStrategy;
  /** Worktrees folder location */
  worktreesFolder: string;
  /** Summary explanation in plain language */
  explanation: string;
  /** Potential risks identified */
  risks: PlanRisk[];
}

/**
 * Plan risk - potential issues with the plan
 */
export interface PlanRisk {
  type: 'overlap' | 'complexity' | 'dependency' | 'integration';
  description: string;
  severity: 'low' | 'medium' | 'high';
  mitigation?: string;
}

/**
 * Plan modification request
 */
export interface PlanModification {
  /** Natural language modification request */
  request: string;
  /** Specific task to modify, if any */
  taskId?: string;
  /** Specific assignment to modify, if any */
  assignmentId?: string;
}

/**
 * Execution state - tracking plan execution
 */
export interface ExecutionState {
  /** Plan being executed */
  planId: string;
  /** Current phase */
  phase: 'preparing' | 'executing' | 'integrating' | 'completed' | 'failed';
  /** Active sessions */
  activeSessions: string[];
  /** Completed tasks */
  completedTasks: string[];
  /** Failed tasks */
  failedTasks: string[];
  /** Integration progress */
  integrationProgress: {
    merged: string[];
    pending: string[];
    conflicted: string[];
  };
}
