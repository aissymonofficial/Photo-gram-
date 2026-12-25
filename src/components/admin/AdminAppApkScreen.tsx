import React, { useEffect, useRef, useState } from 'react';
import {
  Smartphone,
  Upload,
  Download,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Trash2,
  RefreshCw,
  ShieldCheck,
  HardDrive,
  FileArchive,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  ActiveApkInfo,
  ServerAppInfoResponse,
  deleteActiveAppApk,
  fetchActiveAppApkInfo,
  formatApkSize,
  uploadAppApkToTelegram,
} from '../../utils/appDownload';
import { resolveApiUrl } from '../../utils/apiConfig';
import { ConfirmDialog } from '../common/ConfirmDialog';

export const AdminAppApkScreen: React.FC = () => {
  const { currentUser } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [serverInfo, setServerInfo] = useState<ServerAppInfoResponse | null>(null);
  const [activeApk, setActiveApk] = useState<ActiveApkInfo | null>(null);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [versionName, setVersionName] = useState('');
  const [releaseNotes, setReleaseNotes] = useState('');

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStage, setUploadStage] = useState('');
  const [deleting, setDeleting] = useState(false);

  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadInfo = async () => {
    setLoading(true);
    try {
      const info = await fetchActiveAppApkInfo();
      setServerInfo(info);
      setActiveApk(info.apk);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadInfo();
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.apk')) {
      setErrorMsg('শুধুমাত্র বৈধ Android .apk ফাইল নির্বাচন করুন।');
      e.target.value = '';
      return;
    }
    if (file.size <= 0) {
      setErrorMsg('নির্বাচিত ফাইলটি খালি।');
      e.target.value = '';
      return;
    }

    setSelectedFile(file);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!selectedFile) {
      setErrorMsg('আপলোড করার জন্য একটি .apk ফাইল নির্বাচন করুন।');
      return;
    }

    setUploading(true);
    setUploadProgress(2);
    setUploadStage('শুরু হচ্ছে...');

    try {
      const uploaded = await uploadAppApkToTelegram(selectedFile, {
        versionName,
        releaseNotes,
        username: currentUser?.username || 'admin',
        onProgress: (pct, stage) => {
          setUploadProgress(pct);
          setUploadStage(stage);
        },
      });
      setActiveApk(uploaded);
      setServerInfo((prev) =>
        prev ? { ...prev, available: true, apk: uploaded } : prev
      );
      setSelectedFile(null);
      setVersionName('');
      setReleaseNotes('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setSuccessMsg(
        'নতুন Android App (APK) সফলভাবে Telegram Storage-এ আপলোড হয়েছে। এখন Header-এর Download App বাটনে ক্লিক করলে এই নতুন APK ডাউনলোড হবে।'
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'APK আপলোড ব্যর্থ হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveActiveApk = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setDeleting(true);
    try {
      await deleteActiveAppApk();
      setActiveApk(null);
      setServerInfo((prev) => (prev ? { ...prev, available: false, apk: null } : prev));
      setSuccessMsg('বর্তমান APK সরিয়ে ফেলা হয়েছে।');
    } catch (err: any) {
      setErrorMsg(err?.message || 'APK সরানো যায়নি।');
    } finally {
      setDeleting(false);
      setConfirmRemoveOpen(false);
    }
  };

  return (
    <div className="w-full flex-1 p-3.5 md:p-5 space-y-4 overflow-y-auto no-scrollbar pb-28 text-neutral-900 dark:text-neutral-100">
      {/* Header Banner */}
      <div className="p-4 rounded-2xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3">
        <div className="flex items-center space-x-3 min-w-0">
          <div className="p-2.5 rounded-xl bg-amber-500 text-black shrink-0">
            <Smartphone size={18} />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold truncate">Android App (APK) Release</h2>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Admin Panel থেকে APK আপলোড করুন • Telegram Storage-এ সংরক্ষিত হয়
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadInfo()}
          disabled={loading || uploading}
          className="p-2 rounded-xl bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-700 transition-colors shrink-0 cursor-pointer disabled:opacity-50"
          title="Refresh status"
          aria-label="Refresh APK status"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* Storage Mode & Limit Info */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="p-3 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center space-x-2.5">
          <ShieldCheck
            size={16}
            className={
              serverInfo?.telegramConfigured
                ? 'text-emerald-500 shrink-0'
                : 'text-amber-500 shrink-0'
            }
          />
          <div className="min-w-0">
            <span className="text-[10px] text-neutral-500 block font-semibold">
              Telegram Storage
            </span>
            <span className="text-xs font-bold truncate block">
              {loading
                ? 'যাচাই হচ্ছে...'
                : serverInfo?.telegramConfigured
                ? 'সংযুক্ত ও সক্রিয়'
                : 'টোকেন সেট করা হয়নি'}
            </span>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center space-x-2.5">
          <HardDrive size={16} className="text-emerald-500 shrink-0" />
          <div className="min-w-0">
            <span className="text-[10px] text-neutral-500 block font-semibold">
              আপলোড সাইজ সীমা
            </span>
            <span className="text-xs font-bold truncate block">
              আনলিমিটেড (অটো মাল্টি-পার্ট স্টোরেজ)
            </span>
          </div>
        </div>
      </div>

      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-start space-x-2">
          <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-start space-x-2">
          <AlertCircle size={15} className="shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Currently Active APK Card */}
      <div className="p-4 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-extrabold flex items-center space-x-1.5">
            <FileArchive size={15} className="text-amber-500" />
            <span>বর্তমান লাইভ APK</span>
          </span>
          <span
            className={`text-[10px] font-bold ${
              activeApk ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-400'
            }`}
          >
            {activeApk ? '● ডাউনলোডের জন্য প্রস্তুত' : '○ এখনো আপলোড হয়নি'}
          </span>
        </div>

        {activeApk ? (
          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold truncate">{activeApk.fileName}</span>
                {activeApk.versionName && (
                  <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 shrink-0">
                    v{activeApk.versionName}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 flex flex-wrap gap-x-3 gap-y-1">
                <span>সাইজ: {formatApkSize(activeApk.fileSize)}</span>
                {activeApk.partCount && activeApk.partCount > 1 && (
                  <span>পার্ট: {activeApk.partCount}</span>
                )}
                <span>আপলোডকারী: @{activeApk.updatedByUsername || 'admin'}</span>
                {activeApk.updatedAt && (
                  <span>
                    সময়: {new Date(activeApk.updatedAt).toLocaleString()}
                  </span>
                )}
              </div>
              {activeApk.releaseNotes && (
                <p className="text-[11px] text-neutral-600 dark:text-neutral-300 pt-1 border-t border-neutral-200/70 dark:border-neutral-800">
                  {activeApk.releaseNotes}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href={resolveApiUrl(`/api/app/download?t=${Date.now()}`)}
                download={activeApk.fileName}
                className="flex-1 min-w-[160px] py-2 px-3 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-black text-xs font-bold flex items-center justify-center space-x-1.5 hover:opacity-90 transition-opacity"
              >
                <Download size={14} />
                <span>টেস্ট ডাউনলোড করুন</span>
              </a>
              <button
                type="button"
                onClick={() => setConfirmRemoveOpen(true)}
                disabled={deleting || uploading}
                className="py-2 px-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center justify-center space-x-1.5 hover:bg-rose-500/20 transition-colors cursor-pointer disabled:opacity-50"
              >
                {deleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                <span>মুছে ফেলুন</span>
              </button>
            </div>
          </div>
        ) : (
          <p className="text-xs text-neutral-500 dark:text-neutral-400 py-2">
            এখনো কোনো APK আপলোড করা হয়নি। নিচের ফর্ম থেকে আপনার Android অ্যাপের `.apk` ফাইল আপলোড করলে স্বয়ংক্রিয়ভাবে সেটি ওয়েবসাইটের `Download App` বাটনের সাথে যুক্ত হয়ে যাবে।
          </p>
        )}
      </div>

      {/* Upload New APK Form */}
      <form
        onSubmit={handleUpload}
        className="p-4 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-3.5"
      >
        <div className="space-y-0.5">
          <h3 className="text-xs font-extrabold">
            {activeApk ? 'নতুন APK আপলোড করুন (আগেরটি স্বয়ংক্রিয়ভাবে রিপ্লেস হবে)' : 'APK আপলোড করুন'}
          </h3>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
            নতুন ফাইল আপলোড করলে কোড পরিবর্তন ছাড়াই সাথে সাথে ব্যবহারকারীরা নতুন ভার্সন ডাউনলোড করতে পারবেন।
          </p>
        </div>

        {/* File Picker */}
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".apk,application/vnd.android.package-archive"
            onChange={handleFileChange}
            disabled={uploading}
            className="hidden"
            id="admin-apk-file-input"
          />
          <label
            htmlFor="admin-apk-file-input"
            className={`w-full p-4 rounded-xl border-2 border-dashed flex flex-col items-center justify-center text-center space-y-1.5 transition-colors ${
              uploading
                ? 'opacity-60 cursor-not-allowed border-neutral-300 dark:border-neutral-700'
                : 'cursor-pointer border-neutral-300 dark:border-neutral-700 hover:border-amber-500 hover:bg-amber-500/5'
            }`}
          >
            <Upload size={22} className="text-amber-500" />
            {selectedFile ? (
              <>
                <span className="text-xs font-extrabold text-neutral-950 dark:text-white break-all">
                  {selectedFile.name}
                </span>
                <span className="text-[11px] text-neutral-500">
                  সাইজ: {formatApkSize(selectedFile.size)} • পরিবর্তন করতে ক্লিক করুন
                </span>
              </>
            ) : (
              <>
                <span className="text-xs font-bold text-neutral-800 dark:text-neutral-200">
                  .apk ফাইল নির্বাচন করতে এখানে ক্লিক করুন
                </span>
                <span className="text-[10px] text-neutral-500">
                  যেকোনো সাইজের .apk ফাইল আপলোড করা যাবে (কোনো MB লিমিট নেই)
                </span>
              </>
            )}
          </label>
        </div>

        {/* Version Name */}
        <div className="space-y-1">
          <label
            htmlFor="admin-apk-version"
            className="text-[11px] font-bold text-neutral-600 dark:text-neutral-300 block"
          >
            ভার্সন নম্বর (ঐচ্ছিক)
          </label>
          <input
            id="admin-apk-version"
            type="text"
            value={versionName}
            onChange={(e) => setVersionName(e.target.value)}
            disabled={uploading}
            placeholder="যেমন: 1.0.0"
            maxLength={40}
            className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-xs focus:outline-none focus:border-amber-500"
          />
        </div>

        {/* Release Notes */}
        <div className="space-y-1">
          <label
            htmlFor="admin-apk-notes"
            className="text-[11px] font-bold text-neutral-600 dark:text-neutral-300 block"
          >
            রিলিজ নোট / আপডেট বিবরণ (ঐচ্ছিক)
          </label>
          <textarea
            id="admin-apk-notes"
            value={releaseNotes}
            onChange={(e) => setReleaseNotes(e.target.value)}
            disabled={uploading}
            placeholder="এই ভার্সনে কী নতুন যুক্ত হয়েছে..."
            maxLength={600}
            rows={2}
            className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-xs focus:outline-none focus:border-amber-500 resize-none"
          />
        </div>

        {/* Progress Bar */}
        {uploading && (
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-[11px] font-semibold">
              <span className="truncate">{uploadStage}</span>
              <span className="tabular-nums shrink-0 ml-2">{uploadProgress}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
              <div
                className="h-full bg-amber-500 transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(0, uploadProgress))}%` }}
              />
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={!selectedFile || uploading}
          className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold flex items-center justify-center space-x-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {uploading ? (
            <>
              <Loader2 size={15} className="animate-spin" />
              <span>আপলোড হচ্ছে ({uploadProgress}%)...</span>
            </>
          ) : (
            <>
              <Upload size={15} />
              <span>{activeApk ? 'নতুন APK আপলোড ও রিপ্লেস করুন' : 'APK Telegram-এ আপলোড করুন'}</span>
            </>
          )}
        </button>
      </form>
      <ConfirmDialog
        isOpen={confirmRemoveOpen}
        title="বর্তমান APK ফাইলটি মুছে ফেলতে চান?"
        description="এটি মুছে ফেললে ওয়েবসাইটের Download App বাটন থেকে এই APK ডাউনলোড বন্ধ হয়ে যাবে।"
        confirmText="হ্যাঁ, মুছে ফেলুন"
        cancelText="বাতিল"
        loading={deleting}
        onConfirm={handleRemoveActiveApk}
        onCancel={() => setConfirmRemoveOpen(false)}
      />
    </div>
  );
};
