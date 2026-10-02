import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  HelpCircle, 
  ShieldAlert, 
  FileText, 
  CheckCircle2, 
  Send, 
  ChevronRight, 
  AlertCircle, 
  MessageSquare,
  Youtube,
  MessageCircle,
  ExternalLink
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';

interface HelpCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const HelpCenterModal: React.FC<HelpCenterModalProps> = ({ isOpen, onClose }) => {
  const { platformSettings } = useAdmin();
  const [reportText, setReportText] = useState('');
  const [reportSubmitted, setReportSubmitted] = useState(false);

  if (!isOpen) return null;

  const handleSubmitReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportText.trim()) return;
    setReportSubmitted(true);
    setTimeout(() => {
      setReportSubmitted(false);
      setReportText('');
      onClose();
    }, 1500);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs select-none p-3">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0"
        />

        <motion.div
          initial={{ scale: 0.95, opacity: 0, y: 15 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.95, opacity: 0, y: 15 }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          className="w-full max-w-sm bg-white dark:bg-neutral-900 rounded-3xl p-5 border border-neutral-200 dark:border-neutral-800 shadow-2xl z-10 overflow-hidden flex flex-col space-y-4 max-h-[90vh] overflow-y-auto no-scrollbar text-neutral-900 dark:text-neutral-100"
        >
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <HelpCircle size={20} className="text-sky-500" />
              <h2 className="font-bold text-base">Help & Support</h2>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-full text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
            >
              <X size={20} />
            </button>
          </div>

          {/* Official Community Channels */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-400 px-1">
              Official Community & Direct Help
            </span>
            <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden">
              <a
                href={platformSettings.youtubeUrl || 'https://youtube.com/@AiSSYMON'}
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
                href={platformSettings.telegramUrl || 'https://t.me/AiSSYMON_Official'}
                target="_blank"
                rel="noopener noreferrer"
                className="p-3 flex items-center justify-between hover:bg-sky-500/10 transition-colors group"
              >
                <div className="flex items-center space-x-3">
                  <div className="p-1.5 rounded-xl bg-sky-500/10 text-sky-400 group-hover:scale-105 transition-transform">
                    <Send size={15} />
                  </div>
                  <div className="flex flex-col">
                    <span className="text-xs font-bold">Telegram Official Group</span>
                    <span className="text-[10px] text-neutral-400">লাইভ চ্যাট ও নোটিস বোর্ড</span>
                  </div>
                </div>
                <ExternalLink size={14} className="text-sky-400" />
              </a>

              <a
                href={platformSettings.whatsappUrl || 'https://wa.me/8801700000000'}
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

          {/* Quick Help Links */}
          <div className="bg-neutral-50 dark:bg-neutral-800/60 rounded-2xl border border-neutral-200/70 dark:border-neutral-800 divide-y divide-neutral-200/60 dark:divide-neutral-800/60 overflow-hidden">
            <div className="p-3 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer">
              <div className="flex items-center space-x-3">
                <FileText size={18} className="text-sky-500" />
                <span className="text-xs font-semibold">Help Center & FAQ</span>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
            </div>

            <div className="p-3 flex items-center justify-between hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer">
              <div className="flex items-center space-x-3">
                <ShieldAlert size={18} className="text-emerald-500" />
                <span className="text-xs font-semibold">Privacy and Security Guidelines</span>
              </div>
              <ChevronRight size={16} className="text-neutral-400" />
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
                onChange={e => setReportText(e.target.value)}
                className="w-full bg-neutral-100 dark:bg-neutral-800 rounded-xl p-3 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-sky-500 resize-none"
              />

              {reportSubmitted ? (
                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center justify-center space-x-1.5">
                  <CheckCircle2 size={15} />
                  <span>Report submitted to AiS SYMON engineers!</span>
                </div>
              ) : (
                <button
                  type="submit"
                  disabled={!reportText.trim()}
                  className="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-600 disabled:opacity-40 text-white font-bold text-xs flex items-center justify-center space-x-1.5 transition-all shadow-md shadow-sky-500/20 active:scale-98"
                >
                  <Send size={14} />
                  <span>Send Report</span>
                </button>
              )}
            </form>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
