import React, { useState } from 'react';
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
  ExternalLink
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { AdminAnnouncementsModal } from './AdminAnnouncementsModal';

export const AdminSettingsScreen: React.FC = () => {
  const { platformSettings, updatePlatformSettings, announcements } = useAdmin();
  const [showAnnounceModal, setShowAnnounceModal] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [socialSaveSuccess, setSocialSaveSuccess] = useState(false);

  // Community links form state
  const [youtubeUrl, setYoutubeUrl] = useState(platformSettings.youtubeUrl || 'https://youtube.com/@AiSSYMON');
  const [telegramUrl, setTelegramUrl] = useState(platformSettings.telegramUrl || 'https://t.me/AiSSYMON_Official');
  const [whatsappUrl, setWhatsappUrl] = useState(platformSettings.whatsappUrl || 'https://wa.me/8801700000000');
  const [facebookUrl, setFacebookUrl] = useState(platformSettings.facebookUrl || 'https://facebook.com/AiSSYMON');
  const [supportEmail, setSupportEmail] = useState(platformSettings.supportEmail || 'support@aissymon.com');

  React.useEffect(() => {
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

  const handleGalleryUploadAccessChange = async (mode: 'all' | 'vip_only') => {
    await updatePlatformSettings({
      ...platformSettings,
      galleryUploadAccess: mode,
    });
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
      <div className="p-4 rounded-3xl bg-gradient-to-r from-neutral-800 to-neutral-900 text-white space-y-2 border border-neutral-700 shadow-md">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="p-2 rounded-2xl bg-amber-500 text-black">
              <Settings size={20} />
            </div>
            <div>
              <h2 className="text-sm font-extrabold">Platform Master Config</h2>
              <span className="text-[11px] text-neutral-400">
                Live environment toggles, links & global switches
              </span>
            </div>
          </div>
        </div>

        {saveSuccess && (
          <div className="p-2 rounded-xl bg-emerald-500 text-black text-xs font-bold text-center animate-fadeIn">
            Settings updated successfully!
          </div>
        )}
      </div>

      {/* 1. Official Community & Safety Links Management (User Explicit Highlight) */}
      <div className="p-4 rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs space-y-3">
        <div className="flex items-center justify-between border-b border-neutral-100 dark:border-neutral-800 pb-2.5">
          <div className="flex items-center space-x-2">
            <div className="p-1.5 rounded-xl bg-rose-500/10 text-rose-500">
              <Share2 size={16} />
            </div>
            <div>
              <h3 className="text-xs font-extrabold">অফিশিয়াল কমিউনিটি ও সিকিউরিটি লিঙ্ক</h3>
              <p className="text-[10px] text-neutral-400">
                ইউটিউব, টেলিগ্রাম ও হোয়াটসঅ্যাপ লিংক যা ইউজার প্রোফাইল ও সেটিংসে লাইভ শো করবে
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSaveSocialLinks} className="space-y-3">
          {/* YouTube Link */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-300 flex items-center space-x-1.5">
              <Youtube size={14} className="text-red-500" />
              <span>YouTube Channel URL</span>
            </label>
            <input
              type="url"
              value={youtubeUrl}
              onChange={e => setYoutubeUrl(e.target.value)}
              placeholder="https://youtube.com/@AiSSYMON"
              className="w-full bg-neutral-100 dark:bg-neutral-800 rounded-xl px-3 py-2 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 border border-neutral-200 dark:border-neutral-700 focus:outline-none focus:ring-2 focus:ring-red-500"
            />
          </div>

          {/* Telegram Channel / Group */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-300 flex items-center space-x-1.5">
              <Send size={14} className="text-sky-400" />
              <span>Telegram Channel / Community URL</span>
            </label>
            <input
              type="url"
              value={telegramUrl}
              onChange={e => setTelegramUrl(e.target.value)}
              placeholder="https://t.me/AiSSYMON_Official"
              className="w-full bg-neutral-100 dark:bg-neutral-800 rounded-xl px-3 py-2 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 border border-neutral-200 dark:border-neutral-700 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          {/* WhatsApp Support / Group */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-300 flex items-center space-x-1.5">
              <MessageCircle size={14} className="text-emerald-500" />
              <span>WhatsApp Direct Support / Community URL</span>
            </label>
            <input
              type="text"
              value={whatsappUrl}
              onChange={e => setWhatsappUrl(e.target.value)}
              placeholder="https://wa.me/8801700000000"
              className="w-full bg-neutral-100 dark:bg-neutral-800 rounded-xl px-3 py-2 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 border border-neutral-200 dark:border-neutral-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {/* Facebook Page */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-300 flex items-center space-x-1.5">
              <LinkIcon size={14} className="text-blue-500" />
              <span>Facebook Page / Group URL</span>
            </label>
            <input
              type="url"
              value={facebookUrl}
              onChange={e => setFacebookUrl(e.target.value)}
              placeholder="https://facebook.com/AiSSYMON"
              className="w-full bg-neutral-100 dark:bg-neutral-800 rounded-xl px-3 py-2 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 border border-neutral-200 dark:border-neutral-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Support Email */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-neutral-600 dark:text-neutral-300 flex items-center space-x-1.5">
              <Mail size={14} className="text-purple-400" />
              <span>Official Support Email</span>
            </label>
            <input
              type="email"
              value={supportEmail}
              onChange={e => setSupportEmail(e.target.value)}
              placeholder="support@aissymon.com"
              className="w-full bg-neutral-100 dark:bg-neutral-800 rounded-xl px-3 py-2 text-xs text-neutral-900 dark:text-white placeholder-neutral-400 border border-neutral-200 dark:border-neutral-700 focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>

          {socialSaveSuccess && (
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center justify-center space-x-1.5">
              <Check size={15} />
              <span>লিঙ্কগুলো সফলভাবে সেভ ও প্ল্যাটফর্মে আপডেট হয়েছে!</span>
            </div>
          )}

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-black text-xs font-black shadow-md active:scale-98 flex items-center justify-center space-x-1.5 transition-all"
          >
            <Save size={15} />
            <span>Save & Apply Community Links</span>
          </button>
        </form>
      </div>

      {/* Broadcast Announcement Trigger */}
      <button
        onClick={() => setShowAnnounceModal(true)}
        className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-white text-xs font-bold shadow-md active:scale-98 flex items-center justify-between"
      >
        <div className="flex items-center space-x-2">
          <Megaphone size={16} />
          <span>Broadcast Platform Announcement</span>
        </div>
        <span className="text-[10px] bg-black/20 px-2 py-0.5 rounded-full font-bold">
          {announcements.length} Active
        </span>
      </button>

      {/* Platform Toggles */}
      <div className="space-y-2.5">
        <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider">
          Global Feature Switches
        </span>

        {/* Gallery Upload Access Control (Free vs VIP Only) */}
        <div className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <div className="flex items-center space-x-1.5">
                <span className="font-bold text-xs block">সরাসরি গ্যালারি থেকে ছবি আপলোড এক্সেস</span>
                <span className="px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[9px] font-black">
                  {platformSettings.galleryUploadAccess === 'vip_only' ? '👑 VIP ONLY' : '🟢 FREE FOR ALL'}
                </span>
              </div>
              <span className="text-[10px] text-neutral-500 block">
                ইউজাররা সরাসরি ফোন গ্যালারি থেকে ছবি আপলোড করতে পারবে নাকি শুধু VIP Gold Crown ইউজাররা পারবে।
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleGalleryUploadAccessChange('all')}
              className={`p-2.5 rounded-xl border text-left flex flex-col space-y-1 transition-all cursor-pointer ${
                platformSettings.galleryUploadAccess !== 'vip_only'
                  ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold shadow-xs'
                  : 'border-neutral-200 dark:border-neutral-800 text-neutral-500 hover:border-neutral-300'
              }`}
            >
              <span className="text-xs font-black flex items-center space-x-1">
                <span>🟢 সবার জন্য ফ্রি</span>
              </span>
              <span className="text-[10px] opacity-80 leading-snug">সাধারণ ও নতুন সব ইউজার সরাসরি গ্যালারি ফাইল থেকে ছবি আপলোড করতে পারবে।</span>
            </button>

            <button
              type="button"
              onClick={() => handleGalleryUploadAccessChange('vip_only')}
              className={`p-2.5 rounded-xl border text-left flex flex-col space-y-1 transition-all cursor-pointer ${
                platformSettings.galleryUploadAccess === 'vip_only'
                  ? 'border-amber-500 bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold shadow-xs'
                  : 'border-neutral-200 dark:border-neutral-800 text-neutral-500 hover:border-neutral-300'
              }`}
            >
              <span className="text-xs font-black flex items-center space-x-1">
                <span>👑 ভিআইপি শুধুমাত্র</span>
              </span>
              <span className="text-[10px] opacity-80 leading-snug">শুধুমাত্র Gold Crown ভিআইপি মেম্বাররা গ্যালারি থেকে সরাসরি আপলোড করতে পারবে।</span>
            </button>
          </div>
        </div>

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
              Allow new users to sign up for AiS SYMON accounts.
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

        {/* 3. Image URL Policy Enforcement (Mandatory Rule) */}
        <div className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs flex items-center justify-between">
          <div className="space-y-0.5 max-w-[240px]">
            <div className="flex items-center space-x-1.5">
              <span className="font-bold text-xs block">URL-Only Image Mode</span>
              <span className="px-1.5 py-0.2 rounded-md bg-amber-500/10 text-amber-500 text-[9px] font-bold">STRICT</span>
            </div>
            <span className="text-[10px] text-neutral-500 block">
              Direct upload disabled. Images are rendered via verified Image URL/Link previews.
            </span>
          </div>
          <button
            onClick={() => handleToggle('allowUrlUploadsOnly')}
            className={`w-12 h-6 rounded-full transition-colors relative p-0.5 ${
              platformSettings.allowUrlUploadsOnly ? 'bg-amber-500' : 'bg-neutral-300 dark:bg-neutral-700'
            }`}
          >
            <div className={`w-5 h-5 rounded-full bg-white transition-transform ${
              platformSettings.allowUrlUploadsOnly ? 'translate-x-6' : 'translate-x-0'
            }`} />
          </button>
        </div>

        {/* 4. Verification Requests Open */}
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
              platformSettings.allowVerificationRequests ? 'bg-sky-500' : 'bg-neutral-300 dark:bg-neutral-700'
            }`}
          >
            <div className={`w-5 h-5 rounded-full bg-white transition-transform ${
              platformSettings.allowVerificationRequests ? 'translate-x-6' : 'translate-x-0'
            }`} />
          </button>
        </div>

        {/* 5. Direct Messaging System */}
        <div className="p-3.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-xs flex items-center justify-between">
          <div className="space-y-0.5 max-w-[240px]">
            <span className="font-bold text-xs block">Direct Messaging & Inbox</span>
            <span className="text-[10px] text-neutral-500 block">
              Enable real-time chat, calls & photo links.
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
