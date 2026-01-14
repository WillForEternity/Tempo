import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { X, Key, Check, Loader, AlertCircle } from 'lucide-react';

interface SettingsModalProps {
  onClose: () => void;
}

export function SettingsModal({ onClose }: SettingsModalProps) {
  const [apiKey, setApiKey] = useState('');
  const [isConfigured, setIsConfigured] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    checkConfiguration();
  }, []);

  const checkConfiguration = async () => {
    setIsLoading(true);
    try {
      const response = await fetch('/api/config/openai-key');
      const data = await response.json();
      if (data.success) {
        setIsConfigured(data.data.configured);
      }
    } catch {
      // Ignore errors
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async () => {
    if (!apiKey.trim()) {
      setError('Please enter an API key');
      return;
    }

    setIsSaving(true);
    setError(null);
    setSuccess(false);

    try {
      const response = await fetch('/api/config/openai-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: apiKey.trim() }),
      });

      const data = await response.json();

      if (!data.success) {
        throw new Error(data.error);
      }

      setSuccess(true);
      setIsConfigured(true);
      setApiKey('');
      
      // Auto-close after success
      setTimeout(() => onClose(), 1500);
    } catch (err) {
      setError(String(err));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        onClick={e => e.stopPropagation()}
        className="w-full max-w-md bg-tempo-surface border border-tempo-border rounded-xl shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-tempo-border">
          <h2 className="text-lg font-medium text-tempo-text">Settings</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-tempo-surface-2 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-tempo-text-dim" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-4">
          {/* OpenAI API Key */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Key className="w-4 h-4 text-tempo-accent" />
              <h3 className="font-medium text-tempo-text">OpenAI API Key</h3>
            </div>
            
            <p className="text-sm text-tempo-text-dim">
              Tempo uses ChatGPT-4o to generate context files (CLAUDE.md) for each worktree.
              This helps Claude Code understand the Tempo session context automatically.
            </p>

            {isLoading ? (
              <div className="flex items-center gap-2 text-sm text-tempo-text-dim">
                <Loader className="w-4 h-4 animate-spin" />
                Checking configuration...
              </div>
            ) : (
              <>
                {/* Status */}
                <div className={`flex items-center gap-2 text-sm ${isConfigured ? 'text-tempo-accent' : 'text-tempo-text-dim'}`}>
                  {isConfigured ? (
                    <>
                      <Check className="w-4 h-4" />
                      OpenAI API key is configured
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-4 h-4" />
                      Not configured (using fallback template)
                    </>
                  )}
                </div>

                {/* Input */}
                <div className="space-y-2">
                  <input
                    type="password"
                    value={apiKey}
                    onChange={e => setApiKey(e.target.value)}
                    placeholder={isConfigured ? 'Enter new key to update...' : 'sk-...'}
                    className="w-full px-3 py-2 bg-tempo-bg border border-tempo-border rounded-lg text-tempo-text font-mono text-sm placeholder-tempo-text-dim focus:border-tempo-accent focus:outline-none"
                  />
                  <p className="text-xs text-tempo-text-dim">
                    Get your API key from{' '}
                    <a 
                      href="https://platform.openai.com/api-keys" 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="text-tempo-info hover:underline"
                    >
                      platform.openai.com
                    </a>
                  </p>
                </div>
              </>
            )}
          </div>

          {/* Error */}
          {error && (
            <div className="p-3 bg-tempo-error/10 border border-tempo-error/30 rounded-lg text-tempo-error text-sm">
              {error}
            </div>
          )}

          {/* Success */}
          {success && (
            <div className="p-3 bg-tempo-accent/10 border border-tempo-accent/30 rounded-lg text-tempo-accent text-sm flex items-center gap-2">
              <Check className="w-4 h-4" />
              API key saved successfully!
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-3 p-4 border-t border-tempo-border">
          <button
            onClick={onClose}
            className="px-4 py-2 text-tempo-text-dim hover:text-tempo-text transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving || !apiKey.trim()}
            className="flex items-center gap-2 px-4 py-2 bg-tempo-accent text-tempo-bg font-medium rounded-lg hover:bg-tempo-accent/90 transition-colors disabled:opacity-50"
          >
            {isSaving ? (
              <>
                <Loader className="w-4 h-4 animate-spin" />
                Saving...
              </>
            ) : (
              'Save'
            )}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
