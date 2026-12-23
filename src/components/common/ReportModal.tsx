import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, Flag, CheckCircle2, ChevronRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAdmin } from '../../context/AdminContext';

export interface ReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetId: string;
  targetType: 'post' | 'user' | 'story' | 'comment' | 'message';
  targetAuthorUsername?: string;
  targetContentSummary?: string;
}

const REPORT_REASONS = [
  { id: 'spam', title: 'It\'s spam', desc: 'Financial scams, malicious links, repeated unwanted comments' },
  { id: 'hate_speech', title: 'Hate speech or symbols', desc: 'Direct attack against protected characteristics, slurs, degrading memes' },
  { id: 'harassment', title: 'Bullying or harassment', desc: 'Targeted insults, threats, unwanted sexual advances' },
  { id: 'false_information', title: 'False information', desc: 'Misinformation about health, politics, religion, or society' },
  { id: 'nudity_sexual', title: 'Nudity or sexual activity', desc: 'Sexually explicit photos, pornographic material, solicitation' },
  { id: 'violence', title: 'Violence or dangerous organizations', desc: 'Violent threats, physical harm, weapons, self-harm' },
  { id: 'impersonation', title: 'Scam, fraud or impersonation', desc: 'Pretending to be someone else or stealing identity' },
  { id: 'intellectual_property', title: 'Intellectual property violation', desc: 'Copyright infringement without permission' },
  { id: 'other', title: 'Something else', desc: 'Other violations against Social City Community Guidelines' },
];

export const ReportModal: React.FC<ReportModalProps> = ({
  isOpen,
  onClose,
  targetId,
  targetType,
  targetAuthorUsername,
  targetContentSummary,
}) => {
  const { currentUser } = useAuth();
  const { submitReport } = useAdmin();

  const [selectedReason, setSelectedReason] = useState<string | null>(null);
  const [details, setDetails] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async () => {
    if (!selectedReason) return;
    if (!currentUser?.uid) {
      setErrorText('রিপোর্ট পাঠাতে অনুগ্রহ করে প্রথমে লগইন করুন।');
      return;
    }
    if (targetType === 'user' && targetId === currentUser.uid) {
      setErrorText('আপনি নিজের অ্যাকাউন্টে রিপোর্ট করতে পারবেন না।');
      return;
    }
    setIsSubmitting(true);
    setErrorText(null);
    try {
      if (submitReport) {
        await submitReport({
          targetId,
          targetType,
          reporterId: currentUser.uid,
          reporterUsername: currentUser.username,
          reason: selectedReason,
          details: details.trim() || undefined,
          targetAuthorUsername,
          targetContentSummary,
        });
      }
      setIsSuccess(true);
    } catch (err: any) {
      setErrorText(err?.message || 'Failed to submit report. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    setSelectedReason(null);
    setDetails('');
    setIsSuccess(false);
    setErrorText(null);
    onClose();
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[70] w-full h-[100dvh] bg-white dark:bg-black text-neutral-950 dark:text-white select-none flex flex-col overflow-hidden">
        {/* Full-Screen Top Header */}
        <div className="h-12 px-3.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center space-x-2.5 sticky top-0 bg-white/95 dark:bg-black/95 backdrop-blur-md z-20 shrink-0">
          <button
            type="button"
            onClick={handleClose}
            className="min-w-[40px] min-h-[40px] -ml-1.5 flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
            aria-label="Back"
          >
            <ArrowLeft size={21} />
          </button>
          <Flag size={17} className="text-rose-500" />
          <h2 className="font-bold text-sm tracking-tight">Report</h2>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto no-scrollbar">
          <div className="w-full max-w-2xl mx-auto p-4 pb-20">
            {isSuccess ? (
              <div className="py-8 px-4 text-center space-y-4">
                <div className="w-14 h-14 mx-auto rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
                  <CheckCircle2 size={32} />
                </div>
                <div className="space-y-1">
                  <h3 className="font-bold text-base text-neutral-900 dark:text-white">Thanks for letting us know</h3>
                  <p className="text-xs text-neutral-500 leading-relaxed">
                    Your feedback helps us keep the Social City community safe. Our 24/7 Admin Moderation team will review this report immediately.
                  </p>
                </div>
                <button
                  onClick={handleClose}
                  className="w-full py-2.5 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-black font-bold text-xs active:scale-98 transition-transform"
                >
                  Close
                </button>
              </div>
            ) : selectedReason ? (
              /* Step 2: Confirm & Add Details */
              <div className="space-y-4">
                <div className="p-3 bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 text-xs">
                  <span className="text-neutral-400 block text-[10px] uppercase font-bold">Selected Reason:</span>
                  <span className="font-bold text-rose-500">
                    {REPORT_REASONS.find(r => r.id === selectedReason)?.title}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                    Additional Details (Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={details}
                    onChange={e => setDetails(e.target.value)}
                    placeholder="Provide any context that will help the Admin team understand..."
                    className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-hidden resize-none"
                  />
                </div>

                {errorText && (
                  <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold">
                    {errorText}
                  </div>
                )}

                <div className="flex gap-2 pt-2">
                  <button
                    onClick={() => setSelectedReason(null)}
                    className="flex-1 py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 text-xs font-bold active:scale-98"
                  >
                    Back
                  </button>
                  <button
                    onClick={handleSubmit}
                    disabled={isSubmitting}
                    className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 disabled:opacity-50 active:scale-98 transition-transform"
                  >
                    {isSubmitting ? 'Submitting...' : 'Submit Report'}
                  </button>
                </div>
              </div>
            ) : (
              /* Step 1: Select Reason */
              <div className="space-y-3">
                <p className="text-xs font-bold text-neutral-900 dark:text-white">
                  Why are you reporting this {targetType}?
                </p>
                <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden">
                  {REPORT_REASONS.map(reason => (
                    <button
                      key={reason.id}
                      onClick={() => setSelectedReason(reason.id)}
                      className="w-full p-3.5 flex items-center justify-between text-left hover:bg-neutral-100 dark:hover:bg-neutral-800/80 transition-colors group"
                    >
                      <div className="flex flex-col pr-2">
                        <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200 group-hover:text-rose-500">
                          {reason.title}
                        </span>
                        <span className="text-[10px] text-neutral-400">
                          {reason.desc}
                        </span>
                      </div>
                      <ChevronRight size={16} className="text-neutral-400 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </AnimatePresence>
  );
};
