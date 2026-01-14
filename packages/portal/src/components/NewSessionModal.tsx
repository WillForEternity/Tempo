import { useState } from 'react';
import { motion } from 'framer-motion';
import { X, Folder, GitBranch, Loader } from 'lucide-react';
import { useStore } from '../store';

export function NewSessionModal() {
  const { setShowNewSession, createSession } = useStore();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: '',
    task: '',
    repoPath: '',
    baseBranch: 'main',
    createWorktree: true,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      await createSession({
        name: form.name,
        task: form.task,
        repoPath: form.repoPath,
        baseBranch: form.baseBranch,
        createWorktree: form.createWorktree,
      });
      setShowNewSession(false);
    } catch (err) {
      setError(String(err));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={() => setShowNewSession(false)}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        onClick={e => e.stopPropagation()}
        className="w-full max-w-lg bg-tempo-surface border border-tempo-border rounded-xl shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-tempo-border">
          <h2 className="text-lg font-medium text-tempo-text">New Session</h2>
          <button
            onClick={() => setShowNewSession(false)}
            className="p-2 hover:bg-tempo-surface-2 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-tempo-text-dim" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          {/* Name */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-tempo-text">
              Session Name
            </label>
            <input
              type="text"
              value={form.name}
              onChange={e => setForm({ ...form, name: e.target.value })}
              placeholder="e.g., auth-refactor"
              required
              className="w-full px-3 py-2 bg-tempo-bg border border-tempo-border rounded-lg text-tempo-text placeholder-tempo-text-dim focus:border-tempo-accent focus:outline-none"
            />
          </div>

          {/* Task */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-tempo-text">
              Task Description
            </label>
            <textarea
              value={form.task}
              onChange={e => setForm({ ...form, task: e.target.value })}
              placeholder="What should this agent work on?"
              required
              rows={3}
              className="w-full px-3 py-2 bg-tempo-bg border border-tempo-border rounded-lg text-tempo-text placeholder-tempo-text-dim focus:border-tempo-accent focus:outline-none resize-none"
            />
          </div>

          {/* Repository Path */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-tempo-text flex items-center gap-2">
              <Folder className="w-4 h-4" />
              Repository Path
            </label>
            <input
              type="text"
              value={form.repoPath}
              onChange={e => setForm({ ...form, repoPath: e.target.value })}
              placeholder="/path/to/your/repo"
              required
              className="w-full px-3 py-2 bg-tempo-bg border border-tempo-border rounded-lg text-tempo-text font-mono text-sm placeholder-tempo-text-dim focus:border-tempo-accent focus:outline-none"
            />
          </div>

          {/* Base Branch */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-tempo-text flex items-center gap-2">
              <GitBranch className="w-4 h-4" />
              Base Branch
            </label>
            <input
              type="text"
              value={form.baseBranch}
              onChange={e => setForm({ ...form, baseBranch: e.target.value })}
              placeholder="main"
              className="w-full px-3 py-2 bg-tempo-bg border border-tempo-border rounded-lg text-tempo-text font-mono text-sm placeholder-tempo-text-dim focus:border-tempo-accent focus:outline-none"
            />
          </div>

          {/* Create Worktree */}
          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              id="createWorktree"
              checked={form.createWorktree}
              onChange={e => setForm({ ...form, createWorktree: e.target.checked })}
              className="w-4 h-4 rounded border-tempo-border bg-tempo-bg text-tempo-accent focus:ring-tempo-accent"
            />
            <label htmlFor="createWorktree" className="text-sm text-tempo-text">
              Create isolated worktree
              <span className="text-tempo-text-dim ml-1">(recommended)</span>
            </label>
          </div>

          {/* Error */}
          {error && (
            <div className="p-3 bg-tempo-error/10 border border-tempo-error/30 rounded-lg text-tempo-error text-sm">
              {error}
            </div>
          )}

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowNewSession(false)}
              className="px-4 py-2 text-tempo-text-dim hover:text-tempo-text transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="flex items-center gap-2 px-4 py-2 bg-tempo-accent text-tempo-bg font-medium rounded-lg hover:bg-tempo-accent/90 transition-colors disabled:opacity-50"
            >
              {isLoading ? (
                <>
                  <Loader className="w-4 h-4 animate-spin" />
                  Creating...
                </>
              ) : (
                'Create Session'
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
