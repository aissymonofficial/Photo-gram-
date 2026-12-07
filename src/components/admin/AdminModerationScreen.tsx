import React, { useState } from 'react';
import { 
  ShieldAlert, 
  Search, 
  AlertTriangle, 
  Ban, 
  UserX, 
  UserCheck, 
  Plus, 
  X,
  History,
  CheckCircle2,
  Clock
} from 'lucide-react';
import { ModerationAction } from '../../types';
import { useAdmin } from '../../context/AdminContext';
import { Avatar } from '../common/Avatar';

export const AdminModerationScreen: React.FC = () => {
  const { moderationActions, users, warnUser, updateUserStatus } = useAdmin();
  const [showNewPenaltyModal, setShowNewPenaltyModal] = useState(false);
  const [selectedUserUid, setSelectedUserUid] = useState('');
  const [actionType, setActionType] = useState<'warn' | 'restrict' | 'suspend' | 'ban'>('warn');
  const [reason, setReason] = useState('');
  const [severity, setSeverity] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  const [durationDays, setDurationDays] = useState('7');

  const handleIssuePenalty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserUid || !reason.trim()) return;

    if (actionType === 'warn') {
      await warnUser(selectedUserUid, reason.trim(), severity);
    } else {
      const statusMap = {
        restrict: 'restricted',
        suspend: 'suspended',
        ban: 'banned'
      } as const;
      await updateUserStatus(
        selectedUserUid, 
        statusMap[actionType], 
        reason.trim(), 
        actionType === 'suspend' ? parseInt(durationDays, 10) : undefined
      );
    }

    setShowNewPenaltyModal(false);
    setSelectedUserUid('');
    setReason('');
  };

  const handleUnban = async (uid: string, username?: string) => {
    await updateUserStatus(uid, 'active', 'Administrative pardon / restriction lifted');
  };

  return (
    <div className="w-full flex-1 p-3.5 space-y-4 overflow-y-auto no-scrollbar pb-24 text-neutral-900 dark:text-neutral-100">
      {/* Header Banner */}
      <div className="p-3 rounded-2xl bg-red-500/10 border border-red-500/25 flex items-center justify-between gap-2">
        <div className="flex items-center space-x-2 min-w-0">
          <div className="p-2 rounded-xl bg-red-600 text-white shrink-0">
            <ShieldAlert size={18} />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs font-extrabold truncate">মডারেশন ও শাস্তি</h2>
            <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block truncate">
              সতর্কতা, সাসপেনশন ও ব্যান
            </span>
          </div>
        </div>

        <button
          onClick={() => setShowNewPenaltyModal(true)}
          className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold active:scale-95 flex items-center space-x-1 shrink-0"
        >
          <Plus size={13} />
          <span>অ্যাকশন নিন</span>
        </button>
      </div>

      {/* Currently Penalized Accounts */}
      <div className="space-y-2">
        <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider">
          Penalized Accounts ({users.filter(u => u.accountStatus !== 'active').length})
        </span>

        {users.filter(u => u.accountStatus !== 'active').length === 0 ? (
          <div className="p-4 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-center text-xs text-neutral-400">
            No accounts currently banned or suspended.
          </div>
        ) : (
          users.filter(u => u.accountStatus !== 'active').map(user => (
            <div
              key={user.uid}
              className="p-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-red-200 dark:border-red-900/60 flex items-center justify-between"
            >
              <div className="flex items-center space-x-2.5 min-w-0">
                <Avatar
                  src={user.photoURL}
                  alt={user.username}
                  size="sm"
                  hasGoldCrown={user.hasGoldCrown}
                />
                <div className="flex flex-col min-w-0">
                  <span className="font-bold text-xs truncate">@{user.username}</span>
                  <span className="text-[10px] text-neutral-500 truncate">{user.displayName}</span>
                  <span className="text-[9px] text-red-500 font-bold uppercase mt-0.5">
                    Status: {user.accountStatus}
                  </span>
                </div>
              </div>

              <button
                onClick={() => handleUnban(user.uid, user.username)}
                className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold border border-emerald-200 dark:border-emerald-800 active:scale-95 flex items-center space-x-1 shrink-0"
              >
                <UserCheck size={12} />
                <span>সক্রিয়</span>
              </button>
            </div>
          ))
        )}
      </div>

      {/* Moderation History Stream */}
      <div className="space-y-2 pt-2">
        <div className="flex items-center space-x-1.5 text-xs font-bold text-neutral-500 uppercase tracking-wider">
          <History size={14} />
          <span>Moderation Action Stream ({moderationActions.length})</span>
        </div>

        <div className="space-y-2">
          {moderationActions.map(action => (
            <div
              key={action.id}
              className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 text-xs space-y-1"
            >
              <div className="flex items-center justify-between font-bold">
                <span className="text-red-500 uppercase text-[11px] flex items-center space-x-1">
                  <AlertTriangle size={12} />
                  <span>{action.actionType} ({action.severity || 'medium'})</span>
                </span>
                <span className="text-[10px] text-neutral-400">
                  {new Date(action.createdAt).toLocaleDateString()}
                </span>
              </div>
              <p className="text-neutral-800 dark:text-neutral-200 font-semibold">{action.reason}</p>
              <div className="flex items-center justify-between text-[10px] text-neutral-400 pt-0.5">
                <span>Target: @{action.targetAuthorUsername || action.targetId}</span>
                <span>By @{action.adminUsername}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Issue Manual Penalty Modal */}
      {showNewPenaltyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs select-none">
          <div className="w-full max-w-sm bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
              <div className="flex items-center space-x-2">
                <ShieldAlert size={18} className="text-red-500" />
                <span className="font-bold text-sm">Issue Sanction / Penalty</span>
              </div>
              <button onClick={() => setShowNewPenaltyModal(false)} className="p-1 rounded-full text-neutral-400">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleIssuePenalty} className="space-y-3">
              <div>
                <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block mb-1">
                  Target Account
                </label>
                <select
                  required
                  value={selectedUserUid}
                  onChange={e => setSelectedUserUid(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs font-semibold focus:outline-hidden"
                >
                  <option value="">-- Choose Account --</option>
                  {users.map(u => (
                    <option key={u.uid} value={u.uid}>
                      @{u.username} ({u.displayName})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block mb-1">
                  Action Type
                </label>
                <select
                  value={actionType}
                  onChange={e => setActionType(e.target.value as any)}
                  className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs font-semibold focus:outline-hidden"
                >
                  <option value="warn">⚠️ Warning Only</option>
                  <option value="restrict">🔒 Restrict Interaction</option>
                  <option value="suspend">⏸️ Temporary Suspension</option>
                  <option value="ban">🚫 Permanent Platform Ban</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider block mb-1">
                  Reason for Action
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Terms of Service violation regarding reposts"
                  value={reason}
                  onChange={e => setReason(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs focus:outline-hidden"
                />
              </div>

              <div className="flex items-center space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewPenaltyModal(false)}
                  className="flex-1 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-xs font-semibold text-neutral-600 dark:text-neutral-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!selectedUserUid || !reason.trim()}
                  className="flex-1 py-2 rounded-xl bg-red-600 text-white text-xs font-bold shadow-md disabled:opacity-40"
                >
                  Apply Penalty
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
