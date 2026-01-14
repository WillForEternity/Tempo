// Tempo agentd - the local daemon that owns the mechanics
// Creates worktrees, manages sessions, watches state, emits events

export { Daemon } from './daemon.js';
export { SessionRegistry } from './core/session-registry.js';
export { WorktreeManager } from './core/worktree-manager.js';
export { GitWatcher } from './core/git-watcher.js';
export { EventStore } from './core/event-store.js';
export { FileWatcher } from './core/file-watcher.js';
export { OverlapDetector } from './core/overlap-detector.js';
export { Orchestrator } from './core/orchestrator.js';
export { IntegrationManager } from './core/integration-manager.js';
export { ClaudeMdGenerator, getClaudeMdGenerator } from './core/claude-md-generator.js';