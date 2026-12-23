import React from 'react';
import { 
  ShieldCheck, 
  ShieldAlert,
  Crown, 
  CheckCircle2, 
  Lock,
  Database,
  Info
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { Avatar } from '../common/Avatar';

export const AdminAdminsScreen: React.FC = () => {
  const { users, adminUsers } = useAdmin();

  // Retrieve all users configured as admin or super_admin from database
  const dbAdmins = users.filter(u => ['admin', 'superadmin', 'super-admin', 'super_admin'].includes(u.role?.toLowerCase()?.trim() || ''));
  
  // Combine unique administrators
  const combinedAdmins = [...dbAdmins];
  adminUsers.forEach(a => {
    if (!combinedAdmins.some(u => u.uid === a.userId)) {
      const matchedUser = users.find(u => u.uid === a.userId);
      if (matchedUser) {
        combinedAdmins.push(matchedUser);
      }
    }
  });

  return (
    <div className="w-full flex-1 p-3.5 space-y-4 overflow-y-auto no-scrollbar pb-24 text-neutral-900 dark:text-neutral-100">
      {/* Header Security Banner */}
      <div className="p-4 rounded-3xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="p-2.5 rounded-2xl bg-neutral-950 dark:bg-white text-white dark:text-black shadow-md">
              <ShieldCheck size={20} />
            </div>
            <div>
              <h2 className="text-sm font-extrabold flex items-center space-x-1.5">
                <span>এডমিন অফিসার্স ডিরেক্টরি</span>
                <span className="px-2 py-0.5 rounded-full bg-neutral-200 dark:bg-neutral-800 text-neutral-900 dark:text-white text-[10px] font-black uppercase">
                  Locked
                </span>
              </h2>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400 block">
                ডেটাবেস ভেরিফাইড এডমিনিস্ট্রেটরদের তালিকা
              </span>
            </div>
          </div>
          <span className="text-xl font-black text-neutral-900 dark:text-white">
            {combinedAdmins.length}
          </span>
        </div>

        {/* Strict Security Policy Notice */}
        <div className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-1.5 text-xs">
          <div className="flex items-center space-x-1.5 font-bold text-amber-600 dark:text-amber-400">
            <Lock size={13} />
            <span>নিরাপত্তা সতর্কতা ও নির্দেশনা:</span>
          </div>
          <p className="text-[11px] leading-relaxed text-neutral-600 dark:text-neutral-300">
            অ্যাপ্লিকেশন বা এডমিন প্যানেল থেকে কাউকে এডমিন বানানোর সুবিধা সম্পূর্ণ বন্ধ রয়েছে। কাউকে এডমিন পদ দিতে হলে শুধুমাত্র <strong>Firebase Console &gt; Firestore Database</strong>-এর <code className="px-1.5 py-0.5 rounded bg-neutral-200 dark:bg-neutral-800 font-mono text-[10px] text-neutral-900 dark:text-white">users</code> কালেকশনে গিয়ে সংশ্লিষ্ট ইউজারের ডকুমেন্টে <code className="px-1.5 py-0.5 rounded bg-neutral-200 dark:bg-neutral-800 font-mono text-[10px] text-neutral-900 dark:text-white">role: "admin"</code> ম্যানুয়ালি সেট করতে হবে।
          </p>
        </div>
      </div>

      {/* Admin List */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider flex items-center space-x-1.5">
            <Database size={13} className="text-neutral-700 dark:text-neutral-300" />
            <span>সক্রিয় ডেটাবেস এডমিনিস্ট্রেটর ({combinedAdmins.length})</span>
          </span>
          <span className="text-[10px] font-bold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
            🔒 Read Only
          </span>
        </div>

        {combinedAdmins.map((admin, idx) => (
          <div
            key={admin.uid || idx}
            className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs flex items-center justify-between transition-all"
          >
            <div className="flex items-center space-x-3 min-w-0">
              <Avatar
                src={admin.photoURL}
                alt={admin.username}
                size="md"
                hasGoldCrown={admin.hasGoldCrown}
                hologramRingStyle={admin.hologramRingStyle}
              />
              <div className="flex flex-col min-w-0">
                <div className="flex items-center space-x-1.5">
                  <span className="font-bold text-xs truncate">@{admin.username}</span>
                  {admin.isVerified && <CheckCircle2 size={13} className="text-sky-500 shrink-0" />}
                  <Crown size={13} className="text-amber-500 shrink-0" />
                </div>
                <span className="text-[11px] text-neutral-500 truncate">{admin.email || admin.displayName || 'Database Admin'}</span>
                <div className="flex items-center space-x-1.5 mt-1">
                  <span className="text-[9px] px-2 py-0.5 rounded-md font-bold uppercase tracking-wider bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white border border-neutral-200 dark:border-neutral-700">
                    Role: {admin.role || 'admin'}
                  </span>
                  <span className="text-[9px] px-1.5 py-0.5 rounded-md font-semibold text-neutral-400 bg-neutral-100 dark:bg-neutral-800">
                    Firestore DB
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center space-x-1">
              <span className="text-[10px] font-bold text-neutral-900 dark:text-white bg-neutral-100 dark:bg-neutral-800 px-2.5 py-1.5 rounded-xl border border-neutral-200 dark:border-neutral-700 flex items-center space-x-1">
                <ShieldCheck size={12} />
                <span>ভেরিফাইড</span>
              </span>
            </div>
          </div>
        ))}

        {combinedAdmins.length === 0 && (
          <div className="p-8 text-center rounded-3xl bg-neutral-50 dark:bg-neutral-900/50 border border-dashed border-neutral-200 dark:border-neutral-800 space-y-2">
            <ShieldAlert size={28} className="mx-auto text-neutral-400" />
            <p className="text-xs text-neutral-500 font-bold">কোনো এডমিন পাওয়া যায়নি</p>
            <p className="text-[11px] text-neutral-400">
              ফায়ারবেস কনসোলে গিয়ে role: "admin" দিয়ে নতুন এডমিন যোগ করুন।
            </p>
          </div>
        )}
      </div>

      {/* Instructions Card */}
      <div className="p-4 rounded-3xl bg-neutral-100/80 dark:bg-neutral-900/80 border border-neutral-200/80 dark:border-neutral-800 space-y-2">
        <div className="flex items-center space-x-2 text-xs font-bold text-neutral-700 dark:text-neutral-300">
          <Info size={14} className="text-neutral-700 dark:text-neutral-300" />
          <span>ফায়ারবেস থেকে এডমিন দেওয়ার নিয়ম:</span>
        </div>
        <ol className="text-[11px] text-neutral-500 dark:text-neutral-400 space-y-1 list-decimal list-inside pl-1 leading-relaxed">
          <li>Firebase Console ওপেন করে Firestore Database-এ প্রবেশ করুন।</li>
          <li><code className="font-mono text-[10px] bg-neutral-200 dark:bg-neutral-800 px-1 py-0.5 rounded">users</code> কালেকশনে কাঙ্ক্ষিত ইউজার আইডির ডকুমেন্ট সিলেক্ট করুন।</li>
          <li>ফিল্ড হিসেবে <code className="font-mono text-[10px] bg-neutral-200 dark:bg-neutral-800 px-1 py-0.5 rounded">role</code> টাইপ String এবং ভ্যালু <code className="font-mono text-[10px] bg-neutral-200 dark:bg-neutral-800 px-1 py-0.5 rounded">admin</code> লিখে সেভ করুন।</li>
          <li>সেভ করার সাথে সাথেই ইউজার স্বয়ংক্রিয়ভাবে পূর্ণ এডমিন অধিকার পেয়ে যাবে।</li>
        </ol>
      </div>
    </div>
  );
};
