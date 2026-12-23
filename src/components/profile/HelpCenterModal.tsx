import React, { useState } from 'react';
import { AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  ShieldAlert,
  FileText,
  CheckCircle2,
  Send,
  ChevronRight,
  ChevronDown,
  Youtube,
  MessageCircle,
  ExternalLink,
  Loader2,
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { useAuth } from '../../context/AuthContext';
import { sanitizeExternalUrl } from '../../utils/urlUtils';

interface HelpCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const HelpCenterModal: React.FC<HelpCenterModalProps> = ({ isOpen, onClose }) => {
  const { platformSettings, submitReport } = useAdmin();
  const { currentUser } = useAuth();
  const [reportText, setReportText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportSubmitted, setReportSubmitted] = useState(false);
  const [openGuide, setOpenGuide] = useState<'faq' | 'privacy' | null>(null);

  if (!isOpen) return null;

  const youtubeHref = sanitizeExternalUrl(platformSettings.youtubeUrl || 'https://youtube.com/@AiSSYMON') || 'https://youtube.com/@AiSSYMON';
  const telegramHref = sanitizeExternalUrl(platformSettings.telegramUrl || 'https://t.me/aissocialcity') || 'https://t.me/aissocialcity';
  const whatsappHref = sanitizeExternalUrl(platformSettings.whatsappUrl || 'https://wa.me/8801700000000') || 'https://wa.me/8801700000000';

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportText.trim() || isSubmitting) return;
    if (!currentUser?.uid) {
      setReportError('রিপোর্ট পাঠাতে অনুগ্রহ করে প্রথমে লগইন করুন।');
      return;
    }
    setReportError(null);
    setIsSubmitting(true);

    try {
      await submitReport({
        reporterId: currentUser.uid,
        reporterUsername: currentUser.username,
        targetType: 'user',
        targetId: currentUser.uid,
        targetAuthorUsername: currentUser.username,
        targetContentSummary: 'Help Center Support / Issue Report',
        reason: 'Help Center Report',
        details: reportText.trim(),
      });
      setReportSubmitted(true);
      setTimeout(() => {
        setReportSubmitted(false);
        setReportText('');
        onClose();
      }, 1500);
    } catch (err: any) {
      setReportError(err?.message || 'Could not submit report. Please sign in and retry.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[60] w-full h-[100dvh] bg-white dark:bg-black text-neutral-950 dark:text-white flex flex-col overflow-hidden select-none">
        {/* Full-Screen Top Header */}
        <div className="h-12 px-3.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center space-x-2.5 sticky top-0 bg-white/95 dark:bg-black/95 backdrop-blur-md z-20 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] -ml-1.5 flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform cursor-pointer"
            aria-label="Back"
          >
            <ArrowLeft size={21} />
          </button>
          <span className="font-bold text-sm tracking-tight">Help &amp; Support</span>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar">
          <div className="w-full max-w-2xl mx-auto p-4 pb-20 space-y-4">
            {/* Official Community Channels */}
            <div className="space-y-1.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-400 px-1">
                Official Community &amp; Direct Help
              </span>
              <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden">
                <a
                  href={youtubeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3 flex items-center justify-between hover:bg-red-500/10 transition-colors group"
                >
                  <div className="flex items-center space-x-3">
                    <div className="p-1.5 rounded-xl bg-red-500/10 text-red-500 group-hover:scale-105 transition-transform">
                      <Youtube size={16} />
                    </div>
                    <div className="flex flex-col">
                      <span className="text-xs font-bold">YouTube Channel</span>
                      <span className="text-[10px] text-neutral-400">টিউটোরিয়াল ও ভিডিও গাইড</span>
                    </div>
                  </div>
                  <ExternalLink size={14} className="text-red-500" />
                </a>

                <a
                  href={telegramHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors group"
                >
                  <div className="flex items-center space-x-3">
                    <div className="p-1.5 rounded-xl bg-neutral-200/70 dark:bg-neutral-700/70 text-neutral-950 dark:text-white group-hover:scale-105 transition-transform">
                      <Send size={15} />
                    </div>
                    <div className="flex flex-col">
                      <span className="text-xs font-bold">Telegram Official Group</span>
                      <span className="text-[10px] text-neutral-400">লাইভ চ্যাট ও নোটিস বোর্ড</span>
                    </div>
                  </div>
                  <ExternalLink size={14} className="text-neutral-700 dark:text-neutral-300" />
                </a>

                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3 flex items-center justify-between hover:bg-emerald-500/10 transition-colors group"
                >
                  <div className="flex items-center space-x-3">
                    <div className="p-1.5 rounded-xl bg-emerald-500/10 text-emerald-500 group-hover:scale-105 transition-transform">
                      <MessageCircle size={16} />
                    </div>
                    <div className="flex flex-col">
                      <span className="text-xs font-bold">WhatsApp 24/7 Helpline</span>
                      <span className="text-[10px] text-neutral-400">সিকিউরিটি ও পেমেন্ট সাপোর্ট</span>
                    </div>
                  </div>
                  <ExternalLink size={14} className="text-emerald-500" />
                </a>
              </div>
            </div>

            {/* Quick Help Links (Interactive Expandable Drawers) */}
            <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden">
              <div>
                <button
                  type="button"
                  onClick={() => setOpenGuide(prev => (prev === 'faq' ? null : 'faq'))}
                  className="w-full p-3 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer text-left"
                >
                  <div className="flex items-center space-x-3">
                    <FileText size={18} className="text-neutral-800 dark:text-neutral-200" />
                    <span className="text-xs font-semibold">Help Center &amp; FAQ</span>
                  </div>
                  {openGuide === 'faq' ? (
                    <ChevronDown size={16} className="text-neutral-400" />
                  ) : (
                    <ChevronRight size={16} className="text-neutral-400" />
                  )}
                </button>
                {openGuide === 'faq' && (
                  <div className="px-4 pb-3 pt-1 text-[11px] text-neutral-600 dark:text-neutral-300 space-y-2 border-t border-neutral-200/50 dark:border-neutral-800">
                    <div>
                      <strong className="block text-neutral-900 dark:text-white">How do I upload reels &amp; photos?</strong>
                      <span>Tap + in the navigation bar to capture or select media from gallery. Videos automatically stream securely in HD.</span>
                    </div>
                    <div>
                      <strong className="block text-neutral-900 dark:text-white">How do Gold Crown VIP &amp; Verification work?</strong>
                      <span>Submit your transaction proof in Creator Tools or Verification settings. Admin reviews and approves requests in real time.</span>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setOpenGuide(prev => (prev === 'privacy' ? null : 'privacy'))}
                  className="w-full p-3 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer text-left"
                >
                  <div className="flex items-center space-x-3">
                    <ShieldAlert size={18} className="text-emerald-500" />
                    <span className="text-xs font-semibold">Privacy and Security Guidelines</span>
                  </div>
                  {openGuide === 'privacy' ? (
                    <ChevronDown size={16} className="text-neutral-400" />
                  ) : (
                    <ChevronRight size={16} className="text-neutral-400" />
                  )}
                </button>
                {openGuide === 'privacy' && (
                  <div className="px-4 pb-3 pt-1 text-[11px] text-neutral-600 dark:text-neutral-300 space-y-1.5 border-t border-neutral-200/50 dark:border-neutral-800">
                    <p>• Direct messages, calls, and saved posts are restricted exclusively to account participants.</p>
                    <p>• You can block, mute, restrict users, or switch your profile to Private at any time from Settings &amp; Privacy.</p>
                    <p>• Never share your password or Admin PIN with anyone.</p>
                  </div>
                )}
              </div>
            </div>

            {/* Report a Problem Form */}
            <div className="space-y-2">
              <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider">
                Report a Problem
              </label>
              <form onSubmit={handleSubmitReport} className="space-y-2">
                <textarea
                  rows={3}
                  placeholder="Briefly describe the issue or glitch you encountered..."
                  value={reportText}
                  onChange={(e) => setReportText(e.target.value)}
                  className="w-full bg-neutral-100 dark:bg-neutral-800 rounded-xl p-3 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-950 dark:focus:ring-white resize-none"
                />

                {reportError && (
                  <div className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs">
                    {reportError}
                  </div>
                )}

                {reportSubmitted ? (
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center justify-center space-x-1.5">
                    <CheckCircle2 size={15} />
                    <span>Report submitted to Social City moderation team!</span>
                  </div>
                ) : (
                  <button
                    type="submit"
                    disabled={!reportText.trim() || isSubmitting}
                    className="w-full py-2.5 rounded-xl bg-neutral-950 dark:bg-white hover:opacity-90 disabled:opacity-40 text-white dark:text-black font-bold text-xs flex items-center justify-center space-x-1.5 transition-all active:scale-98 cursor-pointer"
                  >
                    {isSubmitting ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                    <span>{isSubmitting ? 'Sending...' : 'Send Report'}</span>
                  </button>
                )}
              </form>
            </div>
          </div>
        </div>
      </div>
    </AnimatePresence>
  );
};
