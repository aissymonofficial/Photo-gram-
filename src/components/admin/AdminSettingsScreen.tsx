import React, { useState, useEffect } from 'react';
import { 
  Settings, 
  Shield, 
  Power, 
  Users, 
  Link as LinkIcon, 
  Radio, 
  Bell, 
  Check, 
  Save,
  Megaphone,
  Sparkles,
  Youtube,
  Send,
  MessageCircle,
  Mail,
  Share2,
  ExternalLink,
  HardDrive,
  CheckCircle2,
  AlertTriangle,
  RefreshCw
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { AdminAnnouncementsModal } from './AdminAnnouncementsModal';
import {
  checkTelegramStorageStatus,
  verifyTelegramConnection,
  TelegramStatusInfo,
  TelegramVerifyInfo,
} from '../../utils/telegramMedia';

export const AdminSettingsScreen: React.FC = () => {
  const { platformSettings, updatePlatformSettings, announcements } = useAdmin();
  const [showAnnounceModal, setShowAnnounceModal] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [socialSaveSuccess, setSocialSaveSuccess] = useState(false);
  const [telegramStatus, setTelegramStatus] = useState<TelegramStatusInfo | null>(null);
  const [telegramStatusError, setTelegramStatusError] = useState(false);
  const [verifyResult, setVerifyResult] = useState<TelegramVerifyInfo | null>(null);
  const [verifyingTelegram, setVerifyingTelegram] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  // Community links form state
  const [youtubeUrl, setYoutubeUrl] = useState(platformSettings.youtubeUrl || 'https://youtube.com/@AiSSYMON');
  const [telegramUrl, setTelegramUrl] = useState(platformSettings.telegramUrl || 'https://t.me/aissocialcity');
  const [whatsappUrl, setWhatsappUrl] = useState(platformSettings.whatsappUrl || 'https://wa.me/8801700000000');
  const [facebookUrl, setFacebookUrl] = useState(platformSettings.facebookUrl || 'https://facebook.com/AiSSYMON');
  const [supportEmail, setSupportEmail] = useState(platformSettings.supportEmail || 'support@aissymon.com');

  useEffect(() => {
    checkTelegramStorageStatus()
      .then((info) => {
        setTelegramStatus(info);
        setTelegramStatusError(false);
      })
      .catch(() => {
        setTelegramStatusError(true);
      });
  }, []);

  const handleVerifyTelegram = async () => {
    setVerifyingTelegram(true);
    setVerifyError(null);
    try {
      const [statusInfo, verifyInfo] = await Promise.all([
        checkTelegramStorageStatus().catch(() => null),
        verifyTelegramConnection(),
      ]);
      if (statusInfo) {
        setTelegramStatus(statusInfo);
        setTelegramStatusError(false);
      }
      setVerifyResult(verifyInfo);
    } catch (err: any) {
      setVerifyError(err?.message || 'সংযোগ যাচাই ব্যর্থ হয়েছে।');
    } finally {
      setVerifyingTelegram(false);
    }
  };

  useEffect(() => {
    if (platformSettings.youtubeUrl) setYoutubeUrl(platformSettings.youtubeUrl);
    if (platformSettings.telegramUrl) setTelegramUrl(platformSettings.telegramUrl);
    if (platformSettings.whatsappUrl) setWhatsappUrl(platformSettings.whatsappUrl);
    if (platformSettings.facebookUrl) setFacebookUrl(platformSettings.facebookUrl);
    if (platformSettings.supportEmail) setSupportEmail(platformSettings.supportEmail);
  }, [platformSettings]);

  const handleToggle = async (key: keyof typeof platformSettings) => {
    const updated = {
      ...platformSettings,
      [key]: !platformSettings[key]
    };
    await updatePlatformSettings(updated);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2000);
  };

  const handleSaveSocialLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    await updatePlatformSettings({
      youtubeUrl: youtubeUrl.trim(),
      telegramUrl: telegramUrl.trim(),
      whatsappUrl: whatsappUrl.trim(),
      facebookUrl: facebookUrl.trim(),
      supportEmail: supportEmail.trim(),
    });
    setSocialSaveSuccess(true);
    setTimeout(() => setSocialSaveSuccess(false), 2500);
  };

  return (
    <div className="w-full flex-1 p-3.5 space-y-4 overflow-y-auto no-scrollbar pb-24 text-neutral-900 dark:text-neutral-100">
      {/* Header Banner */}
      <div className="p-3 rounded-2xl bg-neutral-900 text-white space-y-2 border border-neutral-800">
        <div className="flex items-center space-x-2">
          <div className="p-2 rounded-xl bg-amber-500 text-black shrink-0">
            <Settings size={17} />
          </div>
          <div>
            <h2 className="text-xs font-extrabold">প্ল্যাটফর্ম সেটিংস</h2>
            <span className="text-[10px] text-neutral-400">
              সিস্টেম টগল ও কমিউনিটি লিঙ্ক কনফিগারেশন
            </span>
          </div>
        </div>

        {saveSuccess && (
          <div className="p-2 rounded-lg bg-emerald-500 text-black text-[11px] font-bold text-center">
            সেটিংস আপডেট হয়েছে!
          </div>
        )}
      </div>

      {/* Telegram Storage Status Card */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="p-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 text-neutral-950 dark:text-white">
              <HardDrive size={15} />
            </div>
            <div>
              <h3 className="text-xs font-extrabold">Telegram Media Storage</h3>
              <p className="text-[10px] text-neutral-400">Social City Official Storage Backend</p>
            </div>
          </div>

          {telegramStatus?.configured ? (
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-extrabold flex items-center space-x-1">
              <CheckCircle2 size={11} />
              <span>সংযুক্ত</span>
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-extrabold flex items-center space-x-1">
              <AlertTriangle size={11} />
              <span>{telegramStatusError ? 'অফলাইন' : 'Secret Pending'}</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 text-[11px] bg-neutral-50 dark:bg-neutral-900 p-2.5 rounded-xl border border-neutral-100 dark:border-neutral-800">
          <div>
            <span className="text-neutral-400 block text-[9px] uppercase font-bold">Channel Username</span>
            <span className="font-bold text-neutral-950 dark:text-white">{telegramStatus?.channelUsername || '@aissocialcity'}</span>
          </div>
          <div>
            <span className="text-neutral-400 block text-[9px] uppercase font-bold">Channel ID</span>
            <span className="font-mono text-[10px] font-semibold">{telegramStatus?.channelId || '-1006045397288'}</span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-[10px] text-neutral-500">
          <a
            href={telegramStatus?.channelLink || 'https://t.me/aissocialcity'}
            target="_blank"
            rel="noopener noreferrer"
            className="text-neutral-950 dark:text-white hover:underline font-semibold flex items-center space-x-1 shrink-0"
          >
            <span>t.me/aissocialcity</span>
            <ExternalLink size={10} />
          </a>
          <button
            type="button"
            onClick={handleVerifyTelegram}
            disabled={verifyingTelegram}
            className="px-2.5 py-1 rounded-lg bg-neutral-950 dark:bg-white text-white dark:text-black font-bold flex items-center space-x-1 transition-colors disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw size={11} className={verifyingTelegram ? 'animate-spin' : ''} />
            <span>{verifyingTelegram ? 'যাচাই হচ্ছে...' : 'সংযোগ যাচাই করুন'}</span>
          </button>
        </div>

        {verifyError && (
          <div className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-400 text-[10px] font-semibold">
            {verifyError}
          </div>
        )}

        {verifyResult ? (
          <div
            className={`p-2.5 rounded-xl border text-[10px] space-y-1 ${
              verifyResult.ok
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-500/10 border-amber-500/25 text-amber-700 dark:text-amber-300'
            }`}
          >
            <div className="flex items-center justify-between font-bold">
              <span>
                Bot: {verifyResult.botTokenValid ? `${verifyResult.botUsername || 'সক্রিয়'}` : 'টোকেন সেট/যাচাই হয়নি'}
              </span>
              <span>
                Admin: {verifyResult.botIsAdmin ? 'হ্যাঁ' : 'না'}
              </span>
            </div>
            <div className="flex items-center justify-between text-[10px] opacity-90">
              <span>
                Channel: {verifyResult.channelReachable ? verifyResult.channelTitle || verifyResult.channelUsername : 'সংযোগ পাওয়া যায়নি'}
              </span>
              <span>
                Post: {verifyResult.canPostMessages ? 'চালু' : 'বন্ধ'} | Delete: {verifyResult.canDeleteMessages ? 'চালু' : 'বন্ধ'}
              </span>
            </div>
            {verifyResult.errorDetail && (
              <p className="font-semibold pt-0.5">{verifyResult.errorDetail}</p>
            )}
          </div>
        ) : (
          <p className="text-[10px] text-neutral-500">
            {telegramStatus?.configured
              ? 'Bot Token নিরাপদভাবে সক্রিয় আছে — লাইভ পারমিশন দেখতে "সংযোগ যাচাই করুন" চাপুন।'
              : 'Deployment Secret-এ TELEGRAM_BOT_TOKEN যুক্ত করুন এবং Bot-কে চ্যানেলের Admin করুন।'}
          </p>
        )}
      </div>

      {/* 1. Official Community & Safety Links Management */}
      <div className="p-3 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 space-y-2.5">
        <div className="flex items-center space-x-2 border-b border-neutral-100 dark:border-neutral-800 pb-2">
          <div className="p-1.5 rounded-lg bg-rose-500/10 text-rose-500">
            <Share2 size={15} />
          </div>
          <div>
            <h3 className="text-xs font-extrabold">কমিউনিটি ও সিকিউরিটি লিঙ্ক</h3>
            <p className="text-[10px] text-neutral-400">
              ইউটিউব, টেলিগ্রাম ও হোয়াটসঅ্যাপ লিংক
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveSocialLinks} className="space-y-2.5">
          {/* YouTube Link */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-300 flex items-center space-x-1.5">
              <Youtube size={13} className="text-red-500" />
              <span>YouTube Channel URL</span>
            </label>
            <input
              type="url"
              value={youtubeUrl}
              onChange={e => setYoutubeUrl(e.target.value)}
              placeholder="https://youtube.com/@AiSSYMON"
              className="w-full bg-neutral-100 dark:bg-neutral-800 rounded-xl px-3 py-1.5 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 border border-neutral-200 dark:border-neutral-700 focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>

          {/* Telegram Channel / Group */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-300 flex items-center space-x-1.5">
              <Send size={13} className="text-neutral-950 dark:text-white" />
              <span>Telegram Channel URL</span>
            </label>
            <input
              type="url"
              value={telegramUrl}
              onChange={e => setTelegramUrl(e.target.value)}
              placeholder="https://t.me/aissocialcity"
              className="w-full bg-neutral-100 dark:bg-neutral-900 rounded-xl px-3 py-1.5 text-xs text-neutral-950 dark:text-white placeholder-neutral-400 border border-neutral-200 dark:border-neutral-800 focus:outline-none focus:ring-2 focus:ring-neutral-400"
            />
          </div>

          {/* WhatsApp Support / Group */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-300 flex items-center space-x-1.5">
              <MessageCircle size={13} className="text-emerald-500" />
              <span>WhatsApp Support URL</span>
            </label>
            <input
              type="text"
              value={whatsappUrl}
              onChange={e => setWhatsappUrl(e.target.value)}
              placeholder="https://wa.me/8801700000000"
              className="w-full bg-neutral-100 dark:bg-neutral-900 rounded-xl px-3 py-1.5 text-xs text-neutral-950 dark:text-white placeholder-neutral-400 border border-neutral-200 dark:border-neutral-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {/* Facebook Page */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-300 flex items-center space-x-1.5">
              <LinkIcon size={13} className="text-neutral-950 dark:text-white" />
              <span>Facebook Page URL</span>
            </label>
            <input
              type="url"
              value={facebookUrl}
              onChange={e => setFacebookUrl(e.target.value)}
              placeholder="https://facebook.com/AiSSYMON"
              className="w-full bg-neutral-100 dark:bg-neutral-900 rounded-xl px-3 py-1.5 text-xs text-neutral-950 dark:text-white placeholder-neutral-400 border border-neutral-200 dark:border-neutral-800 focus:outline-none focus:ring-2 focus:ring-neutral-400"
            />
          </div>

          {/* Support Email */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-300 flex items-center space-x-1.5">
              <Mail size={13} className="text-neutral-950 dark:text-white" />
              <span>Official Support Email</span>
            </label>
            <input
              type="email"
              value={supportEmail}
              onChange={e => setSupportEmail(e.target.value)}
              placeholder="support@aissymon.com"
              className="w-full bg-neutral-100 dark:bg-neutral-900 rounded-xl px-3 py-1.5 text-xs text-neutral-950 dark:text-white placeholder-neutral-400 border border-neutral-200 dark:border-neutral-800 focus:outline-none focus:ring-2 focus:ring-neutral-400"
            />
          </div>

          {socialSaveSuccess && (
            <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold flex items-center justify-center space-x-1.5">
              <Check size={14} />
              <span>লিঙ্কগুলো সফলভাবে সেভ হয়েছে!</span>
            </div>
          )}

          <button
            type="submit"
            className="w-full py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold active:scale-95 flex items-center justify-center space-x-1.5 transition-all"
          >
            <Save size={14} />
            <span>লিঙ্ক সেভ করুন</span>
          </button>
        </form>
      </div>

      {/* Broadcast Announcement Trigger */}
      <button
        onClick={() => setShowAnnounceModal(true)}
        className="w-full py-2.5 px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold active:scale-98 flex items-center justify-between"
      >
        <div className="flex items-center space-x-2">
          <Megaphone size={15} />
          <span>প্ল্যাটফর্ম ঘোষণা</span>
        </div>
        <span className="text-[10px] bg-black/15 px-2 py-0.5 rounded-full font-bold tabular-nums">
          {announcements.length} Active
        </span>
      </button>

      {/* Platform Toggles */}
      <div className="space-y-2.5">
        <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider">
          গ্লোবাল ফিচার কন্ট্রোল
        </span>

        {/* 1. Maintenance Mode */}
        <div className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs flex items-center justify-between">
          <div className="space-y-0.5 max-w-[240px]">
            <span className="font-bold text-xs block">Platform Maintenance Mode</span>
            <span className="text-[10px] text-neutral-500 block">
              When enabled, only administrators can access the system.
            </span>
          </div>
          <button
            onClick={() => handleToggle('maintenanceMode')}
            className={`w-12 h-6 rounded-full transition-colors relative p-0.5 ${
              platformSettings.maintenanceMode ? 'bg-amber-500' : 'bg-neutral-300 dark:bg-neutral-700'
            }`}
          >
            <div className={`w-5 h-5 rounded-full bg-white transition-transform ${
              platformSettings.maintenanceMode ? 'translate-x-6' : 'translate-x-0'
            }`} />
          </button>
        </div>

        {/* 2. User Registration Open */}
        <div className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs flex items-center justify-between">
          <div className="space-y-0.5 max-w-[240px]">
            <span className="font-bold text-xs block">Public User Registration</span>
            <span className="text-[10px] text-neutral-500 block">
              Allow new users to sign up for Social City accounts.
            </span>
          </div>
          <button
            onClick={() => handleToggle('userRegistrationOpen')}
            className={`w-12 h-6 rounded-full transition-colors relative p-0.5 ${
              platformSettings.userRegistrationOpen ? 'bg-emerald-500' : 'bg-neutral-300 dark:bg-neutral-700'
            }`}
          >
            <div className={`w-5 h-5 rounded-full bg-white transition-transform ${
              platformSettings.userRegistrationOpen ? 'translate-x-6' : 'translate-x-0'
            }`} />
          </button>
        </div>

        {/* 3. Verification Requests Open */}
        <div className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs flex items-center justify-between">
          <div className="space-y-0.5 max-w-[240px]">
            <span className="font-bold text-xs block">Verification Applications</span>
            <span className="text-[10px] text-neutral-500 block">
              Accept new badge verification requests from profile settings.
            </span>
          </div>
          <button
            onClick={() => handleToggle('allowVerificationRequests')}
            className={`w-12 h-6 rounded-full transition-colors relative p-0.5 ${
              platformSettings.allowVerificationRequests ? 'bg-neutral-950 dark:bg-white' : 'bg-neutral-300 dark:bg-neutral-700'
            }`}
          >
            <div className={`w-5 h-5 rounded-full transition-transform ${
              platformSettings.allowVerificationRequests
                ? 'translate-x-6 bg-white dark:bg-black'
                : 'translate-x-0 bg-white'
            }`} />
          </button>
        </div>

        {/* 4. Direct Messaging System */}
        <div className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs flex items-center justify-between">
          <div className="space-y-0.5 max-w-[240px]">
            <span className="font-bold text-xs block">Direct Messaging & Inbox</span>
            <span className="text-[10px] text-neutral-500 block">
              Enable real-time chat, calls & direct photos/videos.
            </span>
          </div>
          <button
            onClick={() => handleToggle('allowDirectMessaging')}
            className={`w-12 h-6 rounded-full transition-colors relative p-0.5 ${
              platformSettings.allowDirectMessaging ? 'bg-emerald-500' : 'bg-neutral-300 dark:bg-neutral-700'
            }`}
          >
            <div className={`w-5 h-5 rounded-full bg-white transition-transform ${
              platformSettings.allowDirectMessaging ? 'translate-x-6' : 'translate-x-0'
            }`} />
          </button>
        </div>
      </div>

      <AdminAnnouncementsModal
        isOpen={showAnnounceModal}
        onClose={() => setShowAnnounceModal(false)}
      />
    </div>
  );
};
