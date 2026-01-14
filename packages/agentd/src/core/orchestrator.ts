// Orchestrator - turns human intent into workspace topology and task decomposition
// This is the intelligence layer that proposes plans

import { nanoid } from 'nanoid';
import type {
  UserIntent,
  OrchestrationPlan,
  Task,
  AgentAssignment,
  IntegrationStrategy,
  PlanRisk,
  WorkspaceTopology,
} from '@tempo/shared';
import { WorktreeManager } from './worktree-manager.js';

export interface OrchestratorConfig {
  /** Default parallelism strategy */
  defaultParallelism: 'sequential' | 'parallel' | 'auto';
  /** Maximum concurrent agents */
  maxConcurrent: number;
}

/**
 * Orchestrator - decomposes user intent into executable plans
 * 
 * This is designed to be enhanced with LLM integration, but starts with
 * sensible heuristics that work without external dependencies.
 */
export class Orchestrator {
  private worktrees: WorktreeManager;
  private config: OrchestratorConfig;

  constructor(worktrees: WorktreeManager, config?: Partial<OrchestratorConfig>) {
    this.worktrees = worktrees;
    this.config = {
      defaultParallelism: config?.defaultParallelism || 'parallel',
      maxConcurrent: config?.maxConcurrent || 5,
    };
  }

  /**
   * Create an orchestration plan from user intent
   */
  createPlan(intent: UserIntent): OrchestrationPlan {
    const planId = nanoid();
    const worktreesFolder = this.worktrees.getWorktreesFolder(intent.repoPath);

    // Parse intent into tasks
    const tasks = this.decomposeTasks(intent);
    
    // Determine workspace topology for each task
    const assignments = this.assignAgents(tasks, intent);
    
    // Determine integration strategy
    const integrationStrategy = this.determineIntegrationStrategy(assignments);
    
    // Identify risks
    const risks = this.identifyRisks(tasks, assignments);
    
    // Generate explanation
    const explanation = this.generateExplanation(assignments, integrationStrategy);

    return {
      id: planId,
      intent,
      createdAt: new Date().toISOString(),
      tasks,
      assignments,
      integrationStrategy,
      worktreesFolder,
      explanation,
      risks,
    };
  }

  /**
   * Decompose intent into tasks
   * 
   * This uses heuristics. In a production system, this would use an LLM
   * to intelligently break down the goal.
   */
  private decomposeTasks(intent: UserIntent): Task[] {
    const tasks: Task[] = [];
    const goal = intent.goal.toLowerCase();

    // Simple heuristic: if goal mentions multiple things separated by "and", split
    const parts = intent.goal.split(/\s+and\s+|\s*,\s*/i).filter(p => p.trim());
    
    if (parts.length > 1) {
      // Multiple distinct tasks
      for (let i = 0; i < parts.length; i++) {
        tasks.push({
          id: nanoid(),
          name: this.generateTaskName(parts[i]),
          description: parts[i].trim(),
          dependsOn: [],
          complexity: this.estimateComplexity(parts[i]),
          tags: this.extractTags(parts[i]),
          likelyPaths: this.inferLikelyPaths(parts[i]),
        });
      }
    } else {
      // Single task
      tasks.push({
        id: nanoid(),
        name: this.generateTaskName(intent.goal),
        description: intent.goal,
        dependsOn: [],
        complexity: this.estimateComplexity(intent.goal),
        tags: this.extractTags(intent.goal),
        likelyPaths: this.inferLikelyPaths(intent.goal),
      });
    }

    // Infer dependencies based on keyword analysis
    this.inferDependencies(tasks);

    return tasks;
  }

  /**
   * Assign agents to tasks with workspace topology
   */
  private assignAgents(tasks: Task[], intent: UserIntent): AgentAssignment[] {
    const assignments: AgentAssignment[] = [];
    const parallelism = intent.parallelism || this.config.defaultParallelism;

    // Group tasks that should share a workspace
    const groups = this.groupRelatedTasks(tasks);

    let order = 0;
    for (const group of groups) {
      if (group.length === 1) {
        // Single task - isolated worktree
        const task = group[0];
        assignments.push({
          task,
          agentName: task.name,
          topology: { type: 'isolated', reason: 'Independent task benefits from isolation' },
          branch: this.worktrees.generateBranchName(task.name),
          order: parallelism === 'sequential' ? order++ : 0,
        });
      } else {
        // Multiple related tasks - consider sharing
        const shouldShare = this.shouldShareWorkspace(group);
        
        if (shouldShare) {
          // Shared workspace with sequential execution
          const sharedBranch = this.worktrees.generateBranchName(group[0].name);
          for (let i = 0; i < group.length; i++) {
            assignments.push({
              task: group[i],
              agentName: group[i].name,
              topology: {
                type: 'shared',
                sharedWith: group.filter((_, j) => j !== i).map(t => t.id),
                reason: 'Tightly coupled tasks benefit from shared workspace',
              },
              branch: sharedBranch,
              order: order + i,
            });
          }
          order += group.length;
        } else {
          // Isolated worktrees for each
          for (const task of group) {
            assignments.push({
              task,
              agentName: task.name,
              topology: { type: 'isolated', reason: 'Parallel execution for maximum throughput' },
              branch: this.worktrees.generateBranchName(task.name),
              order: parallelism === 'sequential' ? order++ : 0,
            });
          }
        }
      }
    }

    return assignments;
  }

  /**
   * Determine integration strategy based on assignments
   */
  private determineIntegrationStrategy(assignments: AgentAssignment[]): IntegrationStrategy {
    const isolatedCount = assignments.filter(a => a.topology.type === 'isolated').length;
    const sharedCount = assignments.filter(a => a.topology.type === 'shared').length;

    if (assignments.length === 1) {
      return {
        type: 'trunk-based',
        reason: 'Single agent can merge directly to main',
      };
    }

    if (isolatedCount > 2) {
      return {
        type: 'fan-in',
        integrator: 'human', // Could be an agent
        reason: 'Multiple isolated branches benefit from a single integration point',
      };
    }

    return {
      type: 'sequential',
      order: assignments.map(a => a.task.id),
      reason: 'Sequential integration reduces conflict risk',
    };
  }

  /**
   * Identify potential risks in the plan
   */
  private identifyRisks(tasks: Task[], assignments: AgentAssignment[]): PlanRisk[] {
    const risks: PlanRisk[] = [];

    // Check for overlapping likely paths
    const pathToTasks = new Map<string, string[]>();
    for (const task of tasks) {
      for (const path of task.likelyPaths || []) {
        const existing = pathToTasks.get(path) || [];
        existing.push(task.id);
        pathToTasks.set(path, existing);
      }
    }

    for (const [path, taskIds] of pathToTasks) {
      if (taskIds.length > 1) {
        risks.push({
          type: 'overlap',
          description: `Multiple tasks may touch ${path}`,
          severity: 'medium',
          mitigation: 'Consider sequential execution or assigning one owner',
        });
      }
    }

    // Check for complex tasks
    for (const task of tasks) {
      if (task.complexity === 'complex') {
        risks.push({
          type: 'complexity',
          description: `Task "${task.name}" appears complex`,
          severity: 'low',
          mitigation: 'Consider breaking into smaller subtasks',
        });
      }
    }

    // Check for too many parallel agents
    const parallelAgents = assignments.filter(a => a.order === 0).length;
    if (parallelAgents > this.config.maxConcurrent) {
      risks.push({
        type: 'integration',
        description: `${parallelAgents} agents running in parallel may create merge complexity`,
        severity: 'high',
        mitigation: `Consider limiting to ${this.config.maxConcurrent} concurrent agents`,
      });
    }

    return risks;
  }

  /**
   * Generate human-readable explanation of the plan
   */
  private generateExplanation(assignments: AgentAssignment[], strategy: IntegrationStrategy): string {
    const parts: string[] = [];

    const isolated = assignments.filter(a => a.topology.type === 'isolated');
    const shared = assignments.filter(a => a.topology.type === 'shared');

    if (isolated.length > 0) {
      parts.push(`I'll spin up ${isolated.length} agent${isolated.length > 1 ? 's' : ''} in isolated worktrees for maximum parallelism: ${isolated.map(a => a.agentName).join(', ')}.`);
    }

    if (shared.length > 0) {
      const groups = new Set(shared.map(a => a.branch));
      parts.push(`${groups.size} group${groups.size > 1 ? 's' : ''} of agents will share worktrees because their tasks are tightly coupled.`);
    }

    if (strategy.type === 'fan-in') {
      parts.push(`All branches will be integrated through a single integration point to minimize conflicts.`);
    } else if (strategy.type === 'sequential') {
      parts.push(`Branches will be merged sequentially to ensure clean integration.`);
    } else {
      parts.push(`Work can be merged directly to main when ready.`);
    }

    return parts.join(' ');
  }

  // Helper methods

  private generateTaskName(description: string): string {
    return description
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .split(/\s+/)
      .slice(0, 3)
      .join('-');
  }

  private estimateComplexity(description: string): 'trivial' | 'simple' | 'moderate' | 'complex' {
    const desc = description.toLowerCase();
    
    // Complex indicators
    if (desc.includes('refactor') || desc.includes('rewrite') || desc.includes('migrate')) {
      return 'complex';
    }
    if (desc.includes('implement') || desc.includes('create') || desc.includes('build')) {
      return 'moderate';
    }
    if (desc.includes('fix') || desc.includes('update') || desc.includes('add')) {
      return 'simple';
    }
    return 'trivial';
  }

  private extractTags(description: string): string[] {
    const tags: string[] = [];
    const desc = description.toLowerCase();
    
    if (desc.includes('test')) tags.push('testing');
    if (desc.includes('auth')) tags.push('auth');
    if (desc.includes('api')) tags.push('api');
    if (desc.includes('ui') || desc.includes('frontend')) tags.push('frontend');
    if (desc.includes('backend') || desc.includes('server')) tags.push('backend');
    if (desc.includes('database') || desc.includes('db')) tags.push('database');
    if (desc.includes('fix') || desc.includes('bug')) tags.push('bugfix');
    if (desc.includes('refactor')) tags.push('refactor');
    
    return tags;
  }

  private inferLikelyPaths(description: string): string[] {
    const paths: string[] = [];
    const desc = description.toLowerCase();
    
    if (desc.includes('auth')) paths.push('src/auth', 'lib/auth');
    if (desc.includes('api')) paths.push('src/api', 'api');
    if (desc.includes('test')) paths.push('tests', '__tests__', 'spec');
    if (desc.includes('component')) paths.push('src/components', 'components');
    if (desc.includes('config')) paths.push('config', 'src/config');
    if (desc.includes('database') || desc.includes('model')) paths.push('src/models', 'db', 'prisma');
    
    return paths;
  }

  private inferDependencies(tasks: Task[]): void {
    // Simple heuristic: if a task mentions "after" or references another task, add dependency
    for (const task of tasks) {
      const desc = task.description.toLowerCase();
      
      for (const other of tasks) {
        if (other.id === task.id) continue;
        
        const otherName = other.name.toLowerCase();
        if (desc.includes(`after ${otherName}`) || desc.includes(`once ${otherName}`)) {
          task.dependsOn.push(other.id);
        }
      }
    }
  }

  private groupRelatedTasks(tasks: Task[]): Task[][] {
    // Group tasks that share likely paths or tags
    const groups: Task[][] = [];
    const assigned = new Set<string>();

    for (const task of tasks) {
      if (assigned.has(task.id)) continue;

      const group = [task];
      assigned.add(task.id);

      for (const other of tasks) {
        if (assigned.has(other.id)) continue;
        
        // Check for shared paths
        const sharedPaths = (task.likelyPaths || []).filter(
          p => (other.likelyPaths || []).includes(p)
        );
        
        // Check for shared tags
        const sharedTags = task.tags.filter(t => other.tags.includes(t));
        
        if (sharedPaths.length > 0 || sharedTags.length > 1) {
          group.push(other);
          assigned.add(other.id);
        }
      }

      groups.push(group);
    }

    return groups;
  }

  private shouldShareWorkspace(tasks: Task[]): boolean {
    // Share if tasks are truly interdependent (many shared paths or explicit dependencies)
    let sharedPathCount = 0;
    let dependencyCount = 0;

    for (const task of tasks) {
      for (const other of tasks) {
        if (task.id === other.id) continue;
        
        const sharedPaths = (task.likelyPaths || []).filter(
          p => (other.likelyPaths || []).includes(p)
        );
        sharedPathCount += sharedPaths.length;
        
        if (task.dependsOn.includes(other.id) || other.dependsOn.includes(task.id)) {
          dependencyCount++;
        }
      }
    }

    // Share if there are many shared paths or explicit dependencies
    return sharedPathCount > 2 || dependencyCount > 0;
  }
}
