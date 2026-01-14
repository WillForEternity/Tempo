// Zustand store for portal state management

import { create } from 'zustand';
import type { Session, SessionSummary, TempoEvent, Overlap, GitStatus, DiffStat } from '@tempo/shared';

const API_BASE = '/api';
const WS_URL = `ws://${window.location.hostname}:7749`;

interface SessionDetailData {
  session: Session;
  events: TempoEvent[];
  gitStatus: GitStatus | null;
  diffStat: DiffStat | null;
  overlaps: Overlap[];
}

interface PortalStore {
  // Connection state
  connected: boolean;
  ws: WebSocket | null;

  // Sessions
  sessions: SessionSummary[];
  selectedSessionId: string | null;
  sessionDetail: SessionDetailData | null;

  // Overlaps
  overlaps: Overlap[];

  // UI state
  showNewSession: boolean;
  filter: {
    status: string[];
    search: string;
  };

  // Actions
  connect: () => void;
  disconnect: () => void;
  fetchSessions: () => Promise<void>;
  selectSession: (id: string | null) => void;
  fetchSessionDetail: (id: string) => Promise<void>;
  createSession: (params: CreateSessionParams) => Promise<Session>;
  stopSession: (id: string) => Promise<void>;
  deleteSession: (id: string, deleteWorktree?: boolean) => Promise<void>;
  setShowNewSession: (show: boolean) => void;
  setFilter: (filter: Partial<PortalStore['filter']>) => void;
  acknowledgeOverlap: (id: string) => Promise<void>;
}

interface CreateSessionParams {
  name: string;
  task: string;
  repoPath: string;
  createWorktree?: boolean;
  baseBranch?: string;
}

export const useStore = create<PortalStore>((set, get) => ({
  // Initial state
  connected: false,
  ws: null,
  sessions: [],
  selectedSessionId: null,
  sessionDetail: null,
  overlaps: [],
  showNewSession: false,
  filter: {
    status: [],
    search: '',
  },

  // Connect to WebSocket
  connect: () => {
    const ws = new WebSocket(WS_URL);

    ws.onopen = () => {
      console.log('[Portal] Connected to agentd');
      set({ connected: true, ws });
    };

    ws.onclose = () => {
      console.log('[Portal] Disconnected from agentd');
      set({ connected: false, ws: null });
      
      // Attempt reconnect after 3 seconds
      setTimeout(() => get().connect(), 3000);
    };

    ws.onerror = (error) => {
      console.error('[Portal] WebSocket error:', error);
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        
        // Handle initial connection state
        if (data.type === 'connected') {
          // Refresh sessions
          get().fetchSessions();
        }
        
        // Handle events
        if (data.type?.startsWith('session.') || 
            data.type?.startsWith('git.') || 
            data.type?.startsWith('fs.') ||
            data.type?.startsWith('overlap.')) {
          // Refresh sessions on relevant events
          get().fetchSessions();
          
          // Refresh detail if viewing affected session
          const { selectedSessionId } = get();
          if (selectedSessionId && data.sessionId === selectedSessionId) {
            get().fetchSessionDetail(selectedSessionId);
          }
        }
      } catch (error) {
        console.error('[Portal] Failed to parse message:', error);
      }
    };

    set({ ws });
  },

  // Disconnect from WebSocket
  disconnect: () => {
    const { ws } = get();
    if (ws) {
      ws.close();
      set({ ws: null, connected: false });
    }
  },

  // Fetch all sessions
  fetchSessions: async () => {
    try {
      const response = await fetch(`${API_BASE}/sessions`);
      const data = await response.json();
      
      if (data.success) {
        set({ sessions: data.data.sessions });
      }
    } catch (error) {
      console.error('[Portal] Failed to fetch sessions:', error);
    }
  },

  // Select a session
  selectSession: (id) => {
    set({ selectedSessionId: id, sessionDetail: null });
    if (id) {
      get().fetchSessionDetail(id);
    }
  },

  // Fetch session detail
  fetchSessionDetail: async (id) => {
    try {
      const response = await fetch(`${API_BASE}/sessions/${id}`);
      const data = await response.json();
      
      if (data.success) {
        set({ sessionDetail: data.data });
      }
    } catch (error) {
      console.error('[Portal] Failed to fetch session detail:', error);
    }
  },

  // Create a new session
  createSession: async (params) => {
    const response = await fetch(`${API_BASE}/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    
    const data = await response.json();
    
    if (!data.success) {
      throw new Error(data.error);
    }
    
    // Refresh sessions
    await get().fetchSessions();
    
    return data.data.session;
  },

  // Stop a session
  stopSession: async (id) => {
    await fetch(`${API_BASE}/sessions/${id}/stop`, { method: 'POST' });
    await get().fetchSessions();
    
    // Clear detail if viewing this session
    if (get().selectedSessionId === id) {
      get().fetchSessionDetail(id);
    }
  },

  // Delete a session
  deleteSession: async (id, deleteWorktree = false) => {
    await fetch(`${API_BASE}/sessions/${id}?deleteWorktree=${deleteWorktree}`, { 
      method: 'DELETE' 
    });
    await get().fetchSessions();
    
    // Clear selection if viewing this session
    if (get().selectedSessionId === id) {
      set({ selectedSessionId: null, sessionDetail: null });
    }
  },

  // Show/hide new session modal
  setShowNewSession: (show) => {
    set({ showNewSession: show });
  },

  // Update filter
  setFilter: (filter) => {
    set({ filter: { ...get().filter, ...filter } });
  },

  // Acknowledge an overlap
  acknowledgeOverlap: async (id) => {
    await fetch(`${API_BASE}/overlaps/${id}/acknowledge`, { method: 'POST' });
    
    // Refresh detail if open
    const { selectedSessionId } = get();
    if (selectedSessionId) {
      await get().fetchSessionDetail(selectedSessionId);
    }
  },
}));
