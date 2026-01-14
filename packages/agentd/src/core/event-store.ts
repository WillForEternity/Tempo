// EventStore - append-only event stream with persistence
// Every action is recorded here with full attribution.
//
// NOTE: This implementation is deliberately "boring" and dependency-free:
// it persists events as JSONL (newline-delimited JSON) in the daemon data dir.
// That keeps installs frictionless (no native modules / node-gyp / Xcode required).

import { EventEmitter } from 'events';
import { nanoid } from 'nanoid';
import { join } from 'path';
import { mkdir, readFile, appendFile } from 'fs/promises';
import type { TempoEvent, EventFilter, BaseEvent } from '@tempo/shared';

type EventPayload = Omit<TempoEvent, 'id' | 'timestamp'>;

export class EventStore extends EventEmitter {
  private dataDir: string;
  private eventCount: number = 0;
  private events: TempoEvent[] = [];
  private filePath: string;
  private writeChain: Promise<void> = Promise.resolve();

  constructor(dataDir: string) {
    super();
    this.dataDir = dataDir;
    this.filePath = join(this.dataDir, 'events.jsonl');
  }

  async initialize(): Promise<void> {
    await mkdir(this.dataDir, { recursive: true });

    // Best-effort load of existing events.
    try {
      const content = await readFile(this.filePath, 'utf8');
      const lines = content.split('\n').filter(l => l.trim().length > 0);
      for (const line of lines) {
        try {
          const evt = JSON.parse(line) as TempoEvent;
          this.events.push(evt);
        } catch {
          // Ignore malformed lines (corruption shouldn't brick the daemon)
        }
      }
      this.eventCount = this.events.length;
    } catch {
      // File doesn't exist yet: that's fine.
      this.eventCount = 0;
      this.events = [];
    }

    console.log(`[EventStore] Initialized with ${this.eventCount} existing events`);
  }

  /**
   * Append a new Tempo event (append-only).
   *
   * Note: this is intentionally NOT named `emit`, because `EventEmitter.emit`
   * has a different signature and overriding it breaks typing.
   */
  append(event: EventPayload): void {
    const fullEvent: TempoEvent = {
      ...event,
      id: nanoid(),
      timestamp: new Date().toISOString(),
    } as TempoEvent;

    // Update in-memory state immediately (truthy UI)
    this.events.push(fullEvent);
    this.eventCount++;

    // Persist in background (serialized)
    const payload = JSON.stringify({
      ...fullEvent,
      payload: JSON.parse(JSON.stringify((fullEvent as BaseEvent & { payload: unknown }).payload || {})),
    });
    this.writeChain = this.writeChain
      .then(() => appendFile(this.filePath, `${payload}\n`, 'utf8'))
      .catch((err) => {
        // Don't throw: persistence failure should be visible in logs, but not crash.
        console.error('[EventStore] Failed to persist event:', err);
      });

    super.emit('event', fullEvent);
  }

  /**
   * Query events with filters (in-memory).
   */
  getEvents(filter: EventFilter = {}): TempoEvent[] {
    let result = this.events;

    if (filter.sessionId) {
      result = result.filter(e => e.sessionId === filter.sessionId);
    }

    if (filter.types && filter.types.length > 0) {
      const types = new Set(filter.types);
      result = result.filter(e => types.has(e.type));
    }

    if (filter.since) {
      const since = new Date(filter.since).getTime();
      result = result.filter(e => new Date(e.timestamp).getTime() >= since);
    }

    if (filter.until) {
      const until = new Date(filter.until).getTime();
      result = result.filter(e => new Date(e.timestamp).getTime() <= until);
    }

    // Newest first (matches previous SQL query)
    result = [...result].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    if (filter.limit) {
      result = result.slice(0, filter.limit);
    }

    return result;
  }

  getSessionEvents(sessionId: string, limit?: number): TempoEvent[] {
    return this.getEvents({ sessionId, limit });
  }

  getRecentEvents(limit: number = 100): TempoEvent[] {
    return this.getEvents({ limit });
  }

  getEventCount(): number {
    return this.eventCount;
  }

  getEventsSince(since: string): TempoEvent[] {
    return this.getEvents({ since });
  }

  clear(): void {
    this.events = [];
    this.eventCount = 0;
    // We intentionally do not truncate the file here (avoid destructive ops by default).
  }

  close(): void {
    // No-op for JSONL store
  }
}
