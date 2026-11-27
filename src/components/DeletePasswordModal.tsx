import React, { useEffect, useState } from 'react';
import { AlertTriangle, Eye, EyeOff, KeyRound, ShieldAlert, X } from 'lucide-react';

interface DeletePasswordModalProps {
  isOpen: boolean;
  title: string;
  targetLabel: string;
  warningText?: string;
  hasDeletePassword: boolean;
  onVerifyAndDelete: (password: string) => Promise<void>;
  onClose: () => void;
}

export const DeletePasswordModal: React.FC<DeletePasswordModalProps> = ({
  isOpen,
  title,
  targetLabel,
  warningText,
  hasDeletePassword,
  onVerifyAndDelete,
  onClose,
}) => {
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setPassword('');
      setShowPwd(false);
      setSubmitting(false);
      setError(null);
    }
  }, [isOpen, targetLabel]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasDeletePassword) return;
    if (!password.trim()) {
      setError('Enter the Admin deletion password.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onVerifyAndDelete(password);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete deletion.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-navy-850 border border-navy-700 rounded-xl w-full max-w-md shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-navy-900 border-b border-navy-700 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-rose-950 border border-rose-700/60 flex items-center justify-center">
              <ShieldAlert className="w-4 h-4 text-rose-400" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">{title}</h3>
              <p className="text-[11px] text-slate-400">Admin deletion password required</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-navy-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="p-3 rounded-lg bg-navy-900 border border-navy-700 space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Selected Record
            </div>
            <div className="text-sm font-bold text-white">{targetLabel}</div>
            {warningText && (
              <div className="text-xs text-rose-300 pt-1 flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-400" />
                <span>{warningText}</span>
              </div>
            )}
          </div>

          {!hasDeletePassword ? (
            <div className="p-3.5 rounded-lg bg-amber-950/60 border border-amber-700/60 text-xs text-amber-200 leading-relaxed">
              No Admin Deletion Password has been configured yet. An Administrator must set the
              Deletion Security Password under{' '}
              <strong className="text-white">Settings → School Profile, Admin &amp; Transition</strong>{' '}
              before any learner or exam can be deleted.
            </div>
          ) : (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-200">
                Enter Admin Deletion Password
              </label>
              <div className="relative">
                <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPwd ? 'text' : 'password'}
                  autoFocus
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Admin deletion password"
                  className="w-full pl-9 pr-10 py-2.5 text-xs border border-navy-700 rounded-lg bg-navy-950 text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  tabIndex={-1}
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="px-3 py-2 rounded-lg bg-rose-950/70 border border-rose-700/60 text-xs text-rose-200 font-medium">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-3.5 py-2 text-xs font-medium border border-navy-600 bg-navy-900 text-slate-200 rounded-lg hover:bg-navy-800"
            >
              Cancel
            </button>
            {hasDeletePassword && (
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-xs font-semibold bg-rose-700 text-white rounded-lg hover:bg-rose-800 disabled:opacity-50"
              >
                {submitting ? 'Verifying...' : 'Confirm Delete'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
