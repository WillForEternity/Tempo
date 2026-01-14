import { useEffect } from 'react';
import { Header } from './components/Header';
import { Dashboard } from './components/Dashboard';
import { SessionDetail } from './components/SessionDetail';
import { NewSessionModal } from './components/NewSessionModal';
import { useStore } from './store';

function App() {
  const { 
    selectedSessionId, 
    showNewSession, 
    connect, 
    disconnect,
    fetchSessions 
  } = useStore();

  useEffect(() => {
    // Connect to WebSocket and fetch initial data
    connect();
    fetchSessions();

    // Poll for updates every 5 seconds
    const interval = setInterval(fetchSessions, 5000);

    return () => {
      disconnect();
      clearInterval(interval);
    };
  }, [connect, disconnect, fetchSessions]);

  return (
    <div className="min-h-screen bg-tempo-bg">
      <Header />
      
      <main className="flex">
        {/* Dashboard - always visible */}
        <div className={`flex-1 transition-all duration-300 ${selectedSessionId ? 'w-1/2' : 'w-full'}`}>
          <Dashboard />
        </div>

        {/* Session Detail - slides in from right */}
        {selectedSessionId && (
          <div className="w-1/2 border-l border-tempo-border animate-slide-up">
            <SessionDetail sessionId={selectedSessionId} />
          </div>
        )}
      </main>

      {/* New Session Modal */}
      {showNewSession && <NewSessionModal />}
    </div>
  );
}

export default App;
