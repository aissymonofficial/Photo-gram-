import React, { useState } from 'react';
import { 
  ShieldAlert, 
  Search, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  Trash2, 
  Ban, 
  ExternalLink,
  ChevronRight,
  Filter,
  User,
  FileText,
  Film,
  MessageSquare,
  MessageCircle
} from 'lucide-react';
import { ReportItem } from '../../types';
import { useAdmin } from '../../context/AdminContext';
import { Avatar } from '../common/Avatar';
import { ConfirmDialog } from '../common/ConfirmDialog';

export const AdminReportsScreen: React.FC = () => {
  const { reports, resolveReport, dismissReport, deletePost, deleteComment, updateUserStatus, warnUser, users, posts, comments } = useAdmin();
  const [activeType, setActiveType] = useState<'all' | 'post' | 'user' | 'comment' | 'message'>('all');
  const [activeStatus, setActiveStatus] = useState<'all' | 'pending' | 'resolved' | 'dismissed'>('pending');
  const [selectedReport, setSelectedReport] = useState<ReportItem | null>(null);
  const [actionNote, setActionNote] = useState('');
  const [pendingConfirmAction, setPendingConfirmAction] = useState<'remove_content' | 'ban_user' | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const filteredReports = reports.filter(r => {
    if (activeType !== 'all' && r.targetType !== activeType) return false;
    if (activeStatus !== 'all' && r.status !== activeStatus) return false;
    return true;
  });

  const findAuthorUid = (report: ReportItem): string => {
    if (report.targetType === 'user') return report.targetId;
    if (report.targetType === 'post') {
      const foundPost = posts.find(p => p.id === report.targetId);
      if (foundPost?.authorId) return foundPost.authorId;
    }
    if (report.targetType === 'comment') {
      const foundComment = (comments || []).find(c => c.id === report.targetId);
      if (foundComment?.authorId) return foundComment.authorId;
    }
    if (report.targetAuthorUsername) {
      const foundUser = users.find(u => u.username.toLowerCase() === report.targetAuthorUsername?.toLowerCase());
      if (foundUser?.uid) return foundUser.uid;
    }
    return report.targetId;
  };

  const handleAction = async (action: 'resolve' | 'dismiss' | 'remove_content' | 'warn_user' | 'ban_user') => {
    if (!selectedReport) return;

    if (action === 'dismiss') {
      await dismissReport(selectedReport.id, actionNote || 'Dismissed by admin');
    } else if (action === 'resolve') {
      await resolveReport(selectedReport.id, 'Resolved without penalties', actionNote);
    } else if (action === 'remove_content') {
      if (selectedReport.targetType === 'post') {
        await deletePost(selectedReport.targetId, `Removed via Report #${selectedReport.id}`);
      } else if (selectedReport.targetType === 'comment') {
        await deleteComment(selectedReport.targetId, `Removed via Report #${selectedReport.id}`);
      }
      await resolveReport(selectedReport.id, 'Content removed from platform', actionNote);
    } else if (action === 'warn_user') {
      const targetUid = findAuthorUid(selectedReport);
      await warnUser(targetUid, actionNote || 'Warning issued following report review', 'high');
      await resolveReport(selectedReport.id, 'Warning issued to author', actionNote);
    } else if (action === 'ban_user') {
      const targetUid = findAuthorUid(selectedReport);
      await updateUserStatus(targetUid, 'banned', actionNote || `Banned via Report #${selectedReport.id}`);
      await resolveReport(selectedReport.id, 'User permanently banned', actionNote);
    }

    setSelectedReport(null);
    setActionNote('');
  };

  const getTargetIcon = (type: string) => {
    switch (type) {
      case 'post': return <FileText size={14} className="text-neutral-950 dark:text-white" />;
      case 'user': return <User size={14} className="text-neutral-950 dark:text-white" />;
      case 'comment': return <MessageSquare size={14} className="text-amber-500" />;
      case 'message': return <MessageCircle size={14} className="text-emerald-500" />;
      default: return <ShieldAlert size={14} className="text-red-500" />;
    }
  };

  return (
    <div className="w-full flex-1 p-3.5 space-y-3.5 overflow-y-auto no-scrollbar pb-24 text-neutral-900 dark:text-neutral-100">
      {/* Header Tabs */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider">
            Reports & Flags Center
          </span>
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-500/10 text-red-500 border border-red-500/20">
            {reports.filter(r => r.status === 'pending').length} Pending
          </span>
        </div>

        {/* Status Filter */}
        <div className="grid grid-cols-4 gap-1.5 text-xs font-bold">
          {(['pending', 'all', 'resolved', 'dismissed'] as const).map(st => (
            <button
              key={st}
              onClick={() => setActiveStatus(st)}
              className={`py-1.5 rounded-xl capitalize transition-all ${
                activeStatus === st
                  ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 shadow-xs'
                  : 'bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-800'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        {/* Type Filter */}
        <div className="flex items-center space-x-1.5 overflow-x-auto no-scrollbar pb-1 text-xs">
          {[
            { id: 'all', label: 'All Categories' },
            { id: 'post', label: '📸 Posts' },
            { id: 'user', label: '👤 Users' },
            { id: 'comment', label: '💬 Comments' },
            { id: 'message', label: '✉️ Messages' },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveType(tab.id as any)}
              className={`px-3 py-1 rounded-full font-bold whitespace-nowrap text-[11px] ${
                activeType === tab.id
                  ? 'bg-amber-500 text-black'
                  : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Reports List */}
      <div className="space-y-2">
        {filteredReports.length === 0 ? (
          <div className="text-center py-12 text-neutral-400 text-xs">
            No reports found for this filter.
          </div>
        ) : (
          filteredReports.map(report => (
            <div
              key={report.id}
              onClick={() => setSelectedReport(report)}
              className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs space-y-2 cursor-pointer active:scale-98"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-1.5">
                  {getTargetIcon(report.targetType)}
                  <span className="font-bold text-xs capitalize">{report.targetType} Report</span>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${
                  report.status === 'pending'
                    ? 'bg-red-50 dark:bg-red-950 text-red-500 border border-red-200 dark:border-red-800'
                    : report.status === 'resolved'
                    ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-500'
                    : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-400'
                }`}>
                  {report.status}
                </span>
              </div>

              <p className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                {report.reason}
              </p>

              {report.details && (
                <p className="text-[11px] text-neutral-500 line-clamp-2">
                  "{report.details}"
                </p>
              )}

              <div className="flex items-center justify-between text-[10px] text-neutral-400 pt-1 border-t border-neutral-100 dark:border-neutral-800">
                <span>ID: #{report.id}</span>
                <span>{new Date(report.createdAt).toLocaleDateString()}</span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Report Action Sheet */}
      {selectedReport && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center md:p-4 bg-black/80 backdrop-blur-xs select-none">
          <div className="w-full md:max-w-lg bg-white dark:bg-black text-neutral-950 dark:text-white rounded-t-3xl md:rounded-3xl border-t md:border border-neutral-200 dark:border-neutral-800 p-4 pb-8 md:pb-5 shadow-2xl space-y-3.5">
            <div className="w-10 h-1 rounded-full bg-neutral-300 dark:bg-neutral-700 mx-auto md:hidden" />

            <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
              <span className="font-bold text-sm">Review Report #{selectedReport.id}</span>
              <button onClick={() => setSelectedReport(null)} className="text-xs font-bold text-neutral-400">
                Cancel
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 text-xs space-y-1.5">
              <div className="flex items-center space-x-1.5 font-bold text-amber-500 uppercase text-[10px]">
                {getTargetIcon(selectedReport.targetType)}
                <span>Target: {selectedReport.targetType} ({selectedReport.targetId})</span>
              </div>
              <p className="font-bold text-neutral-800 dark:text-neutral-200">{selectedReport.reason}</p>
              {selectedReport.details && <p className="text-neutral-500">{selectedReport.details}</p>}
            </div>

            <div>
              <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block mb-1">
                Resolution Note (Optional)
              </label>
              <input
                type="text"
                placeholder="Add audit moderation note..."
                value={actionNote}
                onChange={e => setActionNote(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs focus:outline-hidden"
              />
            </div>

            {/* Actions Grid */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={() => handleAction('dismiss')}
                className="py-2 px-3 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 text-xs font-bold active:scale-95"
              >
                বাতিল
              </button>
              <button
                onClick={() => handleAction('resolve')}
                className="py-2 px-3 rounded-xl bg-emerald-500 text-white text-xs font-bold active:scale-95"
              >
                সমাধান
              </button>
              <button
                onClick={() => setPendingConfirmAction('remove_content')}
                className="py-2 px-3 rounded-xl bg-amber-500 text-black text-xs font-bold active:scale-95 flex items-center justify-center space-x-1 cursor-pointer"
              >
                <Trash2 size={13} />
                <span>কনটেন্ট মুছুন</span>
              </button>
              <button
                onClick={() => setPendingConfirmAction('ban_user')}
                className="py-2 px-3 rounded-xl bg-red-500 text-white text-xs font-bold active:scale-95 flex items-center justify-center space-x-1 cursor-pointer"
              >
                <Ban size={13} />
                <span>ব্যান করুন</span>
              </button>
            </div>
          </div>
        </div>
      )}
      <ConfirmDialog
        isOpen={Boolean(pendingConfirmAction)}
        title={
          pendingConfirmAction === 'ban_user'
            ? 'ইউজারটিকে ব্যান করতে চান?'
            : 'রিপোর্টকৃত কনটেন্ট মুছে ফেলতে চান?'
        }
        description={
          pendingConfirmAction === 'ban_user'
            ? 'নিশ্চিত করলে এই ইউজারের অ্যাকাউন্ট ব্যান করে দেওয়া হবে।'
            : 'নিশ্চিত করলে এই রিপোর্টকৃত পোস্ট বা কমেন্টটি স্থায়ীভাবে মুছে যাবে।'
        }
        confirmText={pendingConfirmAction === 'ban_user' ? 'হ্যাঁ, ব্যান করুন' : 'হ্যাঁ, মুছে ফেলুন'}
        cancelText="বাতিল"
        loading={confirmBusy}
        onConfirm={async () => {
          if (!pendingConfirmAction) return;
          setConfirmBusy(true);
          try {
            await handleAction(pendingConfirmAction);
          } finally {
            setConfirmBusy(false);
            setPendingConfirmAction(null);
          }
        }}
        onCancel={() => setPendingConfirmAction(null)}
      />
    </div>
  );
};
