import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, 
  Wand2, 
  GitBranch, 
  Users, 
  ArrowRight,
  Loader,
  CheckCircle,
  AlertTriangle,
  Play
} from 'lucide-react';
import type { OrchestrationPlan, AgentAssignment } from '@tempo/shared';

interface OrchestrationWizardProps {
  onClose: () => void;
  onExecute: (plan: OrchestrationPlan) => Promise<void>;
}

type Step = 'intent' | 'plan' | 'confirm';

export function OrchestrationWizard({ onClose, onExecute }: OrchestrationWizardProps) {
  const [step, setStep] = useState<Step>('intent');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<OrchestrationPlan | null>(null);

  const [intent, setIntent] = useState({
    goal: '',
    repoPath: '',
    baseBranch: 'main',
    parallelism: 'auto' as 'sequential' | 'parallel' | 'auto',
  });

  const handleGeneratePlan = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/orchestrate/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goal: intent.goal,
          repoPath: intent.repoPath,
          baseBranch: intent.baseBranch,
          parallelism: intent.parallelism,
        }),
      });

      const data = await response.json();

      if (!data.success) {
        throw new Error(data.error);
      }

      setPlan(data.data.plan);
      setStep('plan');
    } catch (err) {
      setError(String(err));
    } finally {
      setIsLoading(false);
    }
  };

  const handleExecute = async () => {
    if (!plan) return;

    setIsLoading(true);
    setError(null);

    try {
      await onExecute(plan);
      onClose();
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
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        onClick={e => e.stopPropagation()}
        className="w-full max-w-2xl bg-tempo-surface border border-tempo-border rounded-xl shadow-2xl max-h-[80vh] overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-tempo-border">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-tempo-accent/10 rounded-lg">
              <Wand2 className="w-5 h-5 text-tempo-accent" />
            </div>
            <div>
              <h2 className="text-lg font-medium text-tempo-text">Orchestration Wizard</h2>
              <p className="text-sm text-tempo-text-dim">Describe your goal, get a parallel execution plan</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-tempo-surface-2 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-tempo-text-dim" />
          </button>
        </div>

        {/* Steps indicator */}
        <div className="flex items-center gap-2 px-4 py-3 border-b border-tempo-border bg-tempo-bg">
          <StepIndicator step={1} current={step === 'intent'} completed={step !== 'intent'} label="Describe" />
          <ArrowRight className="w-4 h-4 text-tempo-text-dim" />
          <StepIndicator step={2} current={step === 'plan'} completed={step === 'confirm'} label="Review Plan" />
          <ArrowRight className="w-4 h-4 text-tempo-text-dim" />
          <StepIndicator step={3} current={step === 'confirm'} completed={false} label="Execute" />
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          <AnimatePresence mode="wait">
            {step === 'intent' && (
              <motion.div
                key="intent"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="space-y-4"
              >
                <div className="space-y-2">
                  <label className="text-sm font-medium text-tempo-text">
                    What do you want to accomplish?
                  </label>
                  <textarea
                    value={intent.goal}
                    onChange={e => setIntent({ ...intent, goal: e.target.value })}
                    placeholder="e.g., Add user authentication with OAuth, implement the dashboard UI, and add comprehensive tests"
                    rows={4}
                    className="w-full px-3 py-2 bg-tempo-bg border border-tempo-border rounded-lg text-tempo-text placeholder-tempo-text-dim focus:border-tempo-accent focus:outline-none resize-none"
                  />
                  <p className="text-xs text-tempo-text-dim">
                    Tip: Separate distinct tasks with "and" or commas to help Tempo decompose the work
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-tempo-text">Repository Path</label>
                    <input
                      type="text"
                      value={intent.repoPath}
                      onChange={e => setIntent({ ...intent, repoPath: e.target.value })}
                      placeholder="/path/to/repo"
                      className="w-full px-3 py-2 bg-tempo-bg border border-tempo-border rounded-lg text-tempo-text font-mono text-sm placeholder-tempo-text-dim focus:border-tempo-accent focus:outline-none"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-medium text-tempo-text">Base Branch</label>
                    <input
                      type="text"
                      value={intent.baseBranch}
                      onChange={e => setIntent({ ...intent, baseBranch: e.target.value })}
                      placeholder="main"
                      className="w-full px-3 py-2 bg-tempo-bg border border-tempo-border rounded-lg text-tempo-text font-mono text-sm placeholder-tempo-text-dim focus:border-tempo-accent focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-tempo-text">Parallelism</label>
                  <div className="flex gap-2">
                    {(['auto', 'parallel', 'sequential'] as const).map(mode => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setIntent({ ...intent, parallelism: mode })}
                        className={`px-3 py-1.5 rounded-lg text-sm capitalize transition-colors ${
                          intent.parallelism === mode
                            ? 'bg-tempo-accent text-tempo-bg'
                            : 'bg-tempo-surface-2 text-tempo-text hover:bg-tempo-border'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

            {step === 'plan' && plan && (
              <motion.div
                key="plan"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="space-y-4"
              >
                {/* Explanation */}
                <div className="p-3 bg-tempo-accent/10 border border-tempo-accent/30 rounded-lg">
                  <p className="text-sm text-tempo-text">{plan.explanation}</p>
                </div>

                {/* Assignments */}
                <div className="space-y-3">
                  <h3 className="text-sm font-medium text-tempo-text-dim uppercase tracking-wider">
                    Agent Assignments
                  </h3>
                  {plan.assignments.map((assignment) => (
                    <AssignmentCard key={assignment.task.id} assignment={assignment} />
                  ))}
                </div>

                {/* Risks */}
                {plan.risks.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-medium text-tempo-text-dim uppercase tracking-wider flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-tempo-warning" />
                      Potential Risks
                    </h3>
                    {plan.risks.map((risk, index) => (
                      <div 
                        key={index}
                        className={`p-2 rounded-lg text-sm ${
                          risk.severity === 'high' 
                            ? 'bg-tempo-error/10 border border-tempo-error/30' 
                            : risk.severity === 'medium'
                            ? 'bg-tempo-warning/10 border border-tempo-warning/30'
                            : 'bg-tempo-info/10 border border-tempo-info/30'
                        }`}
                      >
                        <p className="text-tempo-text">{risk.description}</p>
                        {risk.mitigation && (
                          <p className="text-tempo-text-dim mt-1 text-xs">{risk.mitigation}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Integration Strategy */}
                <div className="p-3 bg-tempo-surface-2 rounded-lg">
                  <h4 className="text-sm font-medium text-tempo-text mb-1">Integration Strategy</h4>
                  <p className="text-sm text-tempo-text-dim">
                    {plan.integrationStrategy.type === 'fan-in' && 'All branches will be integrated through a single integration point.'}
                    {plan.integrationStrategy.type === 'sequential' && 'Branches will be merged one by one in order.'}
                    {plan.integrationStrategy.type === 'trunk-based' && 'Work can be merged directly to the main branch.'}
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Error */}
        {error && (
          <div className="mx-4 mb-4 p-3 bg-tempo-error/10 border border-tempo-error/30 rounded-lg text-tempo-error text-sm">
            {error}
          </div>
        )}

        {/* Actions */}
        <div className="flex justify-between items-center p-4 border-t border-tempo-border">
          <div>
            {step !== 'intent' && (
              <button
                onClick={() => setStep(step === 'confirm' ? 'plan' : 'intent')}
                className="text-tempo-text-dim hover:text-tempo-text transition-colors"
              >
                ← Back
              </button>
            )}
          </div>

          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 text-tempo-text-dim hover:text-tempo-text transition-colors"
            >
              Cancel
            </button>

            {step === 'intent' && (
              <button
                onClick={handleGeneratePlan}
                disabled={isLoading || !intent.goal || !intent.repoPath}
                className="flex items-center gap-2 px-4 py-2 bg-tempo-accent text-tempo-bg font-medium rounded-lg hover:bg-tempo-accent/90 transition-colors disabled:opacity-50"
              >
                {isLoading ? (
                  <>
                    <Loader className="w-4 h-4 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    Generate Plan
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            )}

            {step === 'plan' && (
              <button
                onClick={() => setStep('confirm')}
                className="flex items-center gap-2 px-4 py-2 bg-tempo-accent text-tempo-bg font-medium rounded-lg hover:bg-tempo-accent/90 transition-colors"
              >
                Continue
                <ArrowRight className="w-4 h-4" />
              </button>
            )}

            {step === 'confirm' && (
              <button
                onClick={handleExecute}
                disabled={isLoading}
                className="flex items-center gap-2 px-4 py-2 bg-tempo-accent text-tempo-bg font-medium rounded-lg hover:bg-tempo-accent/90 transition-colors disabled:opacity-50"
              >
                {isLoading ? (
                  <>
                    <Loader className="w-4 h-4 animate-spin" />
                    Executing...
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    Execute Plan
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

function StepIndicator({ 
  step, 
  current, 
  completed, 
  label 
}: { 
  step: number; 
  current: boolean; 
  completed: boolean;
  label: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-medium ${
        current 
          ? 'bg-tempo-accent text-tempo-bg' 
          : completed 
          ? 'bg-tempo-accent/20 text-tempo-accent'
          : 'bg-tempo-surface-2 text-tempo-text-dim'
      }`}>
        {completed ? <CheckCircle className="w-4 h-4" /> : step}
      </div>
      <span className={`text-sm ${current ? 'text-tempo-text' : 'text-tempo-text-dim'}`}>
        {label}
      </span>
    </div>
  );
}

function AssignmentCard({ assignment }: { assignment: AgentAssignment }) {
  return (
    <div className="p-3 bg-tempo-surface-2 rounded-lg border border-tempo-border">
      <div className="flex items-start gap-3">
        <div className="p-2 bg-tempo-info/10 rounded-lg">
          <Users className="w-4 h-4 text-tempo-info" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h4 className="font-medium text-tempo-text">{assignment.agentName}</h4>
            <span className={`px-1.5 py-0.5 text-xs rounded ${
              assignment.topology.type === 'isolated' 
                ? 'bg-tempo-accent/10 text-tempo-accent'
                : 'bg-tempo-purple/10 text-tempo-purple'
            }`}>
              {assignment.topology.type}
            </span>
          </div>
          <p className="text-sm text-tempo-text-dim mt-1">
            {assignment.task.description}
          </p>
          <div className="flex items-center gap-3 mt-2 text-xs text-tempo-text-dim">
            <span className="flex items-center gap-1 font-mono">
              <GitBranch className="w-3 h-3" />
              {assignment.branch}
            </span>
            <span className="capitalize">
              {assignment.task.complexity}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
