// Daemon - the main orchestrator that ties everything together

import express, { Express } from 'express';
import cors from 'cors';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer, Server } from 'http';
import { mkdir } from 'fs/promises';

import { SessionRegistry } from './core/session-registry.js';
import { WorktreeManager } from './core/worktree-manager.js';
import { GitWatcher } from './core/git-watcher.js';
import { EventStore } from './core/event-store.js';
import { FileWatcher } from './core/file-watcher.js';
import { OverlapDetector } from './core/overlap-detector.js';
import { Orchestrator } from './core/orchestrator.js';
import { IntegrationManager } from './core/integration-manager.js';
import { createApiRouter } from './api/router.js';
import type { TempoEvent } from '@tempo/shared';

export interface DaemonConfig {
  port: number;
  dataDir: string;
}

export class Daemon {
  private config: DaemonConfig;
  private app: Express;
  private server: Server | null = null;
  private wss: WebSocketServer | null = null;
  private clients: Set<WebSocket> = new Set();

  // Core components
  public readonly sessions: SessionRegistry;
  public readonly worktrees: WorktreeManager;
  public readonly events: EventStore;
  public readonly gitWatcher: GitWatcher;
  public readonly fileWatcher: FileWatcher;
  public readonly overlapDetector: OverlapDetector;
  public readonly orchestrator: Orchestrator;
  public readonly integrationManager: IntegrationManager;

  private startTime: number = 0;

  constructor(config: DaemonConfig) {
    this.config = config;
    this.app = express();

    // Initialize core components
    this.events = new EventStore(config.dataDir);
    this.sessions = new SessionRegistry(this.events);
    this.worktrees = new WorktreeManager();
    this.gitWatcher = new GitWatcher(this.events);
    this.fileWatcher = new FileWatcher(this.events);
    this.overlapDetector = new OverlapDetector(this.sessions, this.events);
    this.orchestrator = new Orchestrator(this.worktrees);
    this.integrationManager = new IntegrationManager(
      this.sessions,
      this.gitWatcher,
      this.overlapDetector
    );

    // Wire up event broadcasting
    this.events.on('event', (event: TempoEvent) => {
      this.broadcast(event);
    });
  }

  async start(): Promise<void> {
    this.startTime = Date.now();

    // Ensure data directory exists
    await mkdir(this.config.dataDir, { recursive: true });

    // Initialize event store
    await this.events.initialize();

    // Setup Express
    this.app.use(cors());
    this.app.use(express.json());

    // Mount API routes
    const router = createApiRouter(this);
    this.app.use('/api', router);

    // Health check
    this.app.get('/health', (_req, res) => {
      res.json({
        healthy: true,
        status: {
          version: '0.1.0',
          uptime: Date.now() - this.startTime,
          activeSessions: this.sessions.getActiveSessions().length,
          totalEvents: this.events.getEventCount(),
          watchedRepos: this.gitWatcher.getWatchedRepos(),
        },
      });
    });

    // Create HTTP server
    this.server = createServer(this.app);

    // Setup WebSocket server for real-time updates
    this.wss = new WebSocketServer({ server: this.server });
    this.wss.on('connection', (ws) => {
      this.clients.add(ws);
      console.log(`[agentd] WebSocket client connected (${this.clients.size} total)`);

      ws.on('close', () => {
        this.clients.delete(ws);
        console.log(`[agentd] WebSocket client disconnected (${this.clients.size} total)`);
      });

      ws.on('error', (error) => {
        console.error('[agentd] WebSocket error:', error);
        this.clients.delete(ws);
      });

      // Send initial state
      ws.send(JSON.stringify({
        type: 'connected',
        sessions: this.sessions.getAllSessions(),
      }));
    });

    // Start listening
    return new Promise((resolve, reject) => {
      this.server!.listen(this.config.port, () => {
        resolve();
      });
      this.server!.on('error', reject);
    });
  }

  async stop(): Promise<void> {
    // Stop watchers
    this.gitWatcher.stopAll();
    this.fileWatcher.stopAll();

    // Close WebSocket connections
    for (const client of this.clients) {
      client.close();
    }
    this.clients.clear();

    // Close WebSocket server
    if (this.wss) {
      this.wss.close();
    }

    // Close HTTP server
    if (this.server) {
      return new Promise((resolve) => {
        this.server!.close(() => resolve());
      });
    }
  }

  private broadcast(event: TempoEvent): void {
    const message = JSON.stringify(event);
    for (const client of this.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    }
  }

  getStatus() {
    return {
      version: '0.1.0',
      uptime: Date.now() - this.startTime,
      activeSessions: this.sessions.getActiveSessions().length,
      totalEvents: this.events.getEventCount(),
      watchedRepos: this.gitWatcher.getWatchedRepos(),
    };
  }
}
