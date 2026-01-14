// API Router - HTTP endpoints for the portal to communicate with agentd

import { Router, Request, Response } from 'express';
import type { Daemon } from '../daemon.js';
import type {
  CreateSessionRequest,
  ListSessionsRequest,
  UpdateSessionRequest,
  GetEventsRequest,
  GetDiffRequest,
  AcknowledgeOverlapRequest,
  UserIntent,
  PROptions,
} from '@tempo/shared';
import { getClaudeMdGenerator } from '../core/claude-md-generator.js';

export function createApiRouter(daemon: Daemon): Router {
  const router = Router();

  // ==========================================================================
  // Session endpoints
  // ==========================================================================

  /**
   * Create a new session
   */
  router.post('/sessions', async (req: Request, res: Response) => {
    try {
      const body = req.body as CreateSessionRequest;
      
      let worktreePath = body.repoPath;
      let branch = body.branchName || 'main';
      let isMainWorktree = true;

      // Create worktree if requested
      if (body.createWorktree !== false) {
        const result = await daemon.worktrees.createWorktree(body.repoPath, {
          taskName: body.name,
          baseBranch: body.baseBranch,
          branchName: body.branchName,
        });
        worktreePath = result.worktreePath;
        branch = result.branch;
        isMainWorktree = false;

        // Generate CLAUDE.md for Claude Code context
        try {
          const generator = getClaudeMdGenerator();
          await generator.writeToWorktree(worktreePath, {
            sessionName: body.name,
            task: body.task,
            branch: result.branch,
            worktreePath: result.worktreePath,
            repoRoot: body.repoPath,
            baseBranch: result.baseBranch,
          });
        } catch (claudeMdError) {
          console.warn('[router] Failed to generate CLAUDE.md:', claudeMdError);
          // Non-fatal: continue even if CLAUDE.md generation fails
        }

        // Emit worktree created event
        daemon.events.append({
          type: 'worktree.created',
          sessionId: 'system',
          payload: {
            path: result.worktreePath,
            branch: result.branch,
            baseBranch: result.baseBranch,
          },
        });
      }

      // Create session
      const session = daemon.sessions.createSession({
        name: body.name,
        task: body.task,
        repoRoot: body.repoPath,
        worktreePath,
        branch,
        cwd: worktreePath,
        isMainWorktree,
        agentType: body.agentType || 'claude-code',
        tags: body.tags,
        config: body.config,
      });

      // Start watching
      daemon.gitWatcher.watch(session.identity.id, worktreePath);
      daemon.fileWatcher.watch(session.identity.id, worktreePath);

      // Mark as running
      daemon.sessions.updateStatus(session.identity.id, 'running');

      res.json({
        success: true,
        data: {
          session,
          worktreePath,
          branch,
        },
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: String(error),
        timestamp: new Date().toISOString(),
      });
    }
  });

  /**
   * List sessions
   */
  router.get('/sessions', (req: Request, res: Response) => {
    const query = req.query as Partial<ListSessionsRequest>;
    
    let sessions = daemon.sessions.getAllSessions();

    // Filter by status
    if (query.status && Array.isArray(query.status)) {
      sessions = sessions.filter(s => query.status!.includes(s.status));
    }

    // Filter by repo
    if (query.repoPath) {
      sessions = sessions.filter(s => s.workspace.repoRoot === query.repoPath);
    }

    // Exclude stopped unless requested
    if (!query.includeStoped) {
      sessions = sessions.filter(s => s.status !== 'stopped');
    }

    res.json({
      success: true,
      data: {
        sessions: sessions.map(s => ({
          id: s.identity.id,
          name: s.identity.name,
          status: s.status,
          branch: s.workspace.branch,
          lastActivityAt: s.metrics.lastActivityAt,
          filesChanged: s.metrics.filesChanged,
          insertions: s.metrics.insertions,
          deletions: s.metrics.deletions,
          task: s.task,
          hasOverlaps: daemon.overlapDetector.getSessionOverlaps(s.identity.id).length > 0,
          isReadyToIntegrate: s.status === 'ready',
        })),
        total: sessions.length,
      },
      timestamp: new Date().toISOString(),
    });
  });

  /**
   * Get session by ID
   */
  router.get('/sessions/:id', async (req: Request, res: Response) => {
    const session = daemon.sessions.getSession(req.params.id);
    
    if (!session) {
      res.status(404).json({
        success: false,
        error: 'Session not found',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const events = daemon.events.getSessionEvents(session.identity.id, 50);
    const gitStatus = await daemon.gitWatcher.getStatus(session.identity.id);
    const diffStat = await daemon.gitWatcher.getDiffStat(session.identity.id);
    const overlaps = daemon.overlapDetector.getSessionOverlaps(session.identity.id);

    res.json({
      success: true,
      data: {
        session,
        events,
        gitStatus,
        diffStat,
        overlaps,
        integrationReadiness: {
          sessionId: session.identity.id,
          branch: session.workspace.branch,
          isReady: session.status === 'ready' && (gitStatus?.hasStaged === false && gitStatus?.hasUnstaged === false),
          checks: [
            {
              name: 'clean_worktree',
              status: gitStatus?.hasStaged || gitStatus?.hasUnstaged ? 'failed' : 'passed',
              description: 'Working tree is clean',
              required: true,
            },
            {
              name: 'no_conflicts',
              status: gitStatus?.hasConflicts ? 'failed' : 'passed',
              description: 'No merge conflicts',
              required: true,
            },
            {
              name: 'no_unresolved_overlaps',
              status: overlaps.some(o => !o.acknowledged) ? 'failed' : 'passed',
              description: 'No unresolved overlaps',
              required: false,
            },
          ],
          blockers: [],
          warnings: [],
        },
      },
      timestamp: new Date().toISOString(),
    });
  });

  /**
   * Update session
   */
  router.patch('/sessions/:id', (req: Request, res: Response) => {
    const body = req.body as UpdateSessionRequest;
    let session = daemon.sessions.getSession(req.params.id);
    
    if (!session) {
      res.status(404).json({
        success: false,
        error: 'Session not found',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    if (body.status) {
      session = daemon.sessions.updateStatus(req.params.id, body.status);
    }

    if (body.task) {
      session!.task = body.task;
    }

    if (body.tags) {
      session!.tags = body.tags;
    }

    res.json({
      success: true,
      data: { session },
      timestamp: new Date().toISOString(),
    });
  });

  /**
   * Stop session
   */
  router.post('/sessions/:id/stop', async (req: Request, res: Response) => {
    const session = daemon.sessions.getSession(req.params.id);
    
    if (!session) {
      res.status(404).json({
        success: false,
        error: 'Session not found',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // Stop watchers
    daemon.gitWatcher.unwatch(req.params.id);
    await daemon.fileWatcher.unwatch(req.params.id);

    // Update status
    daemon.sessions.stopSession(req.params.id, 'user_stopped');

    // Clear overlaps
    daemon.overlapDetector.clearSessionOverlaps(req.params.id);

    res.json({
      success: true,
      data: { session: daemon.sessions.getSession(req.params.id) },
      timestamp: new Date().toISOString(),
    });
  });

  /**
   * Delete session and optionally its worktree
   */
  router.delete('/sessions/:id', async (req: Request, res: Response) => {
    const session = daemon.sessions.getSession(req.params.id);
    
    if (!session) {
      res.status(404).json({
        success: false,
        error: 'Session not found',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const deleteWorktree = req.query.deleteWorktree === 'true';
    const deleteBranch = req.query.deleteBranch === 'true';

    // Stop watchers
    daemon.gitWatcher.unwatch(req.params.id);
    await daemon.fileWatcher.unwatch(req.params.id);

    // Delete worktree if requested and it's not the main one
    if (deleteWorktree && !session.workspace.isMainWorktree) {
      try {
        await daemon.worktrees.removeWorktree(
          session.workspace.repoRoot,
          session.workspace.worktreePath,
          deleteBranch
        );
      } catch (error) {
        console.error('Failed to delete worktree:', error);
      }
    }

    // Delete session
    daemon.sessions.deleteSession(req.params.id);

    res.json({
      success: true,
      timestamp: new Date().toISOString(),
    });
  });

  // ==========================================================================
  // Event endpoints
  // ==========================================================================

  /**
   * Get events
   */
  router.get('/events', (req: Request, res: Response) => {
    const query = req.query as Partial<GetEventsRequest>;
    
    const events = daemon.events.getEvents({
      sessionId: query.sessionId,
      types: query.types,
      since: query.since,
      until: query.until,
      limit: query.limit ? parseInt(String(query.limit), 10) : 100,
    });

    res.json({
      success: true,
      data: {
        events,
        total: events.length,
        hasMore: false, // Simplified for now
      },
      timestamp: new Date().toISOString(),
    });
  });

  // ==========================================================================
  // Git endpoints
  // ==========================================================================

  /**
   * Get git status for a session
   */
  router.get('/sessions/:id/git/status', async (req: Request, res: Response) => {
    const status = await daemon.gitWatcher.getStatus(req.params.id);
    const diffStat = await daemon.gitWatcher.getDiffStat(req.params.id);

    if (!status) {
      res.status(404).json({
        success: false,
        error: 'Session not found or not being watched',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    res.json({
      success: true,
      data: { status, diffStat },
      timestamp: new Date().toISOString(),
    });
  });

  /**
   * Get diff for a session
   */
  router.get('/sessions/:id/git/diff', async (req: Request, res: Response) => {
    const query = req.query as Partial<GetDiffRequest>;
    
    const diff = await daemon.gitWatcher.getDiff(req.params.id, query.path);
    const stat = await daemon.gitWatcher.getDiffStat(req.params.id);

    res.json({
      success: true,
      data: { diff, stat },
      timestamp: new Date().toISOString(),
    });
  });

  /**
   * List worktrees for a repo
   */
  router.get('/worktrees', async (req: Request, res: Response) => {
    const repoPath = req.query.repoPath as string;
    
    if (!repoPath) {
      res.status(400).json({
        success: false,
        error: 'repoPath query parameter is required',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    try {
      const worktrees = await daemon.worktrees.listWorktrees(repoPath);
      res.json({
        success: true,
        data: { worktrees },
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: String(error),
        timestamp: new Date().toISOString(),
      });
    }
  });

  // ==========================================================================
  // Overlap endpoints
  // ==========================================================================

  /**
   * Get overlaps
   */
  router.get('/overlaps', (req: Request, res: Response) => {
    const overlaps = daemon.overlapDetector.getOverlaps({
      sessionId: req.query.sessionId as string | undefined,
      severity: req.query.severity as 'info' | 'warning' | 'critical' | undefined,
      acknowledged: req.query.acknowledged === 'true' ? true : req.query.acknowledged === 'false' ? false : undefined,
    });

    res.json({
      success: true,
      data: { overlaps },
      timestamp: new Date().toISOString(),
    });
  });

  /**
   * Acknowledge an overlap
   */
  router.post('/overlaps/:id/acknowledge', (req: Request, res: Response) => {
    const body = req.body as Partial<AcknowledgeOverlapRequest>;
    
    const success = daemon.overlapDetector.acknowledgeOverlap(
      req.params.id,
      body.resolution
        ? {
            ...body.resolution,
            resolvedAt: new Date().toISOString(),
          }
        : undefined
    );
    
    if (!success) {
      res.status(404).json({
        success: false,
        error: 'Overlap not found',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    res.json({
      success: true,
      timestamp: new Date().toISOString(),
    });
  });

  // ==========================================================================
  // Orchestration endpoints
  // ==========================================================================

  /**
   * Create an orchestration plan from intent
   */
  router.post('/orchestrate/plan', (req: Request, res: Response) => {
    try {
      const intent = req.body as UserIntent;
      const plan = daemon.orchestrator.createPlan(intent);
      
      res.json({
        success: true,
        data: { plan },
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: String(error),
        timestamp: new Date().toISOString(),
      });
    }
  });

  /**
   * Execute an orchestration plan (create all sessions)
   */
  router.post('/orchestrate/execute', async (req: Request, res: Response) => {
    try {
      const { plan } = req.body;
      const createdSessions = [];

      for (const assignment of plan.assignments) {
        // Create worktree
        const worktreeResult = await daemon.worktrees.createWorktree(plan.intent.repoPath, {
          taskName: assignment.task.name,
          branchName: assignment.branch,
          baseBranch: plan.intent.baseBranch,
        });

        // Generate CLAUDE.md for Claude Code context
        try {
          const generator = getClaudeMdGenerator();
          await generator.writeToWorktree(worktreeResult.worktreePath, {
            sessionName: assignment.agentName,
            task: assignment.task.description,
            branch: worktreeResult.branch,
            worktreePath: worktreeResult.worktreePath,
            repoRoot: plan.intent.repoPath,
            baseBranch: worktreeResult.baseBranch,
          });
        } catch (claudeMdError) {
          console.warn('[router] Failed to generate CLAUDE.md:', claudeMdError);
        }

        // Create session
        const session = daemon.sessions.createSession({
          name: assignment.agentName,
          task: assignment.task.description,
          repoRoot: plan.intent.repoPath,
          worktreePath: worktreeResult.worktreePath,
          branch: worktreeResult.branch,
          cwd: worktreeResult.worktreePath,
          isMainWorktree: false,
          agentType: 'claude-code',
          tags: assignment.task.tags,
        });

        // Start watching
        daemon.gitWatcher.watch(session.identity.id, worktreeResult.worktreePath);
        daemon.fileWatcher.watch(session.identity.id, worktreeResult.worktreePath);

        // Mark as running
        daemon.sessions.updateStatus(session.identity.id, 'running');

        createdSessions.push(session);
      }

      res.json({
        success: true,
        data: {
          sessions: createdSessions,
          plan,
        },
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: String(error),
        timestamp: new Date().toISOString(),
      });
    }
  });

  // ==========================================================================
  // Integration endpoints
  // ==========================================================================

  /**
   * Check integration readiness
   */
  router.get('/sessions/:id/integration/readiness', async (req: Request, res: Response) => {
    try {
      const readiness = await daemon.integrationManager.checkReadiness(req.params.id);
      
      res.json({
        success: true,
        data: { readiness },
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: String(error),
        timestamp: new Date().toISOString(),
      });
    }
  });

  /**
   * Create integration plan
   */
  router.post('/sessions/:id/integration/plan', async (req: Request, res: Response) => {
    try {
      const { targetBranch, method } = req.body;
      const plan = await daemon.integrationManager.createPlan(
        req.params.id,
        targetBranch || 'main',
        method || 'merge'
      );
      
      res.json({
        success: true,
        data: { plan },
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: String(error),
        timestamp: new Date().toISOString(),
      });
    }
  });

  /**
   * Get integration commands
   */
  router.get('/sessions/:id/integration/commands', (req: Request, res: Response) => {
    try {
      const session = daemon.sessions.getSession(req.params.id);
      if (!session) {
        res.status(404).json({
          success: false,
          error: 'Session not found',
          timestamp: new Date().toISOString(),
        });
        return;
      }

      const targetBranch = (req.query.targetBranch as string) || 'main';
      const method = (req.query.method as 'merge' | 'squash' | 'rebase' | 'cherry-pick') || 'merge';
      
      const commands = daemon.integrationManager.getIntegrationCommands(
        session,
        targetBranch,
        method
      );
      
      res.json({
        success: true,
        data: { commands },
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: String(error),
        timestamp: new Date().toISOString(),
      });
    }
  });

  /**
   * Generate PR commands
   */
  router.post('/sessions/:id/integration/pr', (req: Request, res: Response) => {
    try {
      const session = daemon.sessions.getSession(req.params.id);
      if (!session) {
        res.status(404).json({
          success: false,
          error: 'Session not found',
          timestamp: new Date().toISOString(),
        });
        return;
      }

      const options = req.body as PROptions;
      const commands = daemon.integrationManager.getPRCommands(session, options);
      
      res.json({
        success: true,
        data: { commands },
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: String(error),
        timestamp: new Date().toISOString(),
      });
    }
  });

  // ==========================================================================
  // Configuration endpoints
  // ==========================================================================

  /**
   * Set OpenAI API key for CLAUDE.md generation
   */
  router.post('/config/openai-key', (req: Request, res: Response) => {
    try {
      const { apiKey } = req.body;
      
      if (!apiKey || typeof apiKey !== 'string') {
        res.status(400).json({
          success: false,
          error: 'apiKey is required',
          timestamp: new Date().toISOString(),
        });
        return;
      }

      const generator = getClaudeMdGenerator();
      generator.setApiKey(apiKey);

      res.json({
        success: true,
        message: 'OpenAI API key configured. CLAUDE.md will now be generated using ChatGPT-4o.',
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: String(error),
        timestamp: new Date().toISOString(),
      });
    }
  });

  /**
   * Check if OpenAI is configured
   */
  router.get('/config/openai-key', (_req: Request, res: Response) => {
    const generator = getClaudeMdGenerator();
    res.json({
      success: true,
      data: {
        configured: generator.isConfigured(),
      },
      timestamp: new Date().toISOString(),
    });
  });

  // ==========================================================================
  // Status endpoint
  // ==========================================================================

  /**
   * Get daemon status
   */
  router.get('/status', (_req: Request, res: Response) => {
    res.json({
      success: true,
      data: daemon.getStatus(),
      timestamp: new Date().toISOString(),
    });
  });

  return router;
}
