import React, { useState } from 'react';
import { 
  Activity, 
  Search, 
  Filter, 
  Clock, 
  Shield, 
  FileSpreadsheet, 
  RefreshCw 
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';

export const AdminAuditLogsScreen: React.FC = () => {
  const { auditLogs } = useAdmin();
  const [searchQuery, setSearchQuery] = useState('');
  const [actionFilter, setActionFilter] = useState('all');

  const filteredLogs = auditLogs.filter(log => {
    const matchesSearch = 
      log.action.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.adminUsername.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (log.targetName && log.targetName.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (log.reason && log.reason.toLowerCase().includes(searchQuery.toLowerCase()));

    if (!matchesSearch) return false;
    if (actionFilter !== 'all' && log.action !== actionFilter) return false;
    return true;
  });

  return (
    <div className="w-full flex-1 p-3.5 space-y-3.5 overflow-y-auto no-scrollbar pb-24 text-neutral-900 dark:text-neutral-100">
      {/* Header */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider">
            Immutable Audit Trail ({auditLogs.length})
          </span>
          <span className="text-[10px] text-amber-500 font-bold flex items-center space-x-1">
            <Shield size={12} />
            <span>Cryptographic Log</span>
          </span>
        </div>

        <div className="relative flex items-center">
          <Search size={16} className="absolute left-3 text-neutral-400" />
          <input
            type="text"
            placeholder="Search audit actions, admins, targets, reasons..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full bg-white dark:bg-neutral-900 rounded-2xl pl-9 pr-3.5 py-2.5 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-hidden focus:ring-2 focus:ring-amber-500 border border-neutral-200 dark:border-neutral-800 shadow-xs"
          />
        </div>
      </div>

      {/* Log Feed */}
      <div className="space-y-2">
        {filteredLogs.length === 0 ? (
          <div className="text-center py-12 text-neutral-400 text-xs">
            No audit records match the filter.
          </div>
        ) : (
          filteredLogs.map(log => (
            <div
              key={log.id}
              className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs text-xs space-y-1.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-amber-500 text-[11px] font-mono">
                  {log.action}
                </span>
                <span className="text-[10px] text-neutral-400 flex items-center space-x-1">
                  <Clock size={11} />
                  <span>{new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {new Date(log.timestamp).toLocaleDateString()}</span>
                </span>
              </div>

              {log.reason && (
                <p className="text-neutral-800 dark:text-neutral-200 font-medium">
                  {log.reason}
                </p>
              )}

              <div className="flex items-center justify-between text-[10px] text-neutral-500 pt-1 border-t border-neutral-100 dark:border-neutral-800/60">
                <span>Target: <strong className="text-neutral-700 dark:text-neutral-300">{log.targetName || log.targetId}</strong></span>
                <span>By: <strong className="text-neutral-700 dark:text-neutral-300">@{log.adminUsername}</strong> ({log.adminRole})</span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
