import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Hash,
  AtSign,
  Wand2,
  Maximize2,
  Minimize2,
  Clapperboard,
  MapPin,
  Info,
  PlusSquare,
  Globe,
  Users,
  Star,
  Lock,
  Settings,
  Archive,
  ArrowUpCircle,
  X,
  Check,
  Music,
  ExternalLink,
  RotateCcw,
} from 'lucide-react';
import { MentionAutocompleteInput } from '../common/MentionAutocompleteInput';
import { sanitizeExternalUrl } from '../../utils/urlUtils';
import { MediaDrawStroke, MediaStickerOverlay, MediaTextOverlay } from '../../types';
import { MediaOverlaysLayer } from './MediaOverlaysLayer';

export interface PublishExtraMediaThumb {
  id: string;
  src?: string;
  isVideo?: boolean;
}

export interface TikTokPublishDetailsViewProps {
  mode: 'video' | 'post';
  coverSrc?: string;
  videoPreviewSrc?: string;
  filterClass?: string;
  videoFit?: 'contain' | 'cover';
  textOverlays?: MediaTextOverlay[];
  stickerOverlays?: MediaStickerOverlay[];
  drawStrokes?: MediaDrawStroke[];
  extraMediaThumbs?: PublishExtraMediaThumb[];
  onSelectExtraThumb?: (index: number) => void;
  onBack: () => void;
  onEditCover: () => void;
  onAddMedia: () => void;
  canAddMoreMedia?: boolean;

  title: string;
  onChangeTitle: (val: string) => void;
  caption: string;
  onChangeCaption: (val: string) => void;

  location: string;
  onChangeLocation: (val: string) => void;

  externalLink: string;
  onChangeExternalLink: (val: string) => void;
  externalLinkTitle: string;
  onChangeExternalLinkTitle: (val: string) => void;

  isPromotional: boolean;
  onChangeIsPromotional: (val: boolean) => void;
  isAiGenerated: boolean;
  onChangeIsAiGenerated: (val: boolean) => void;

  audience: 'public' | 'followers' | 'close_friends' | 'private';
  onChangeAudience: (val: 'public' | 'followers' | 'close_friends' | 'private') => void;

  taggedPeople: string;
  onChangeTaggedPeople: (val: string) => void;

  allowComments?: boolean;
  onChangeAllowComments?: (val: boolean) => void;
  hideLikesCount?: boolean;
  onChangeHideLikesCount?: (val: boolean) => void;
  allowSharing?: boolean;
  onChangeAllowSharing?: (val: boolean) => void;
  preserveOriginalQuality: boolean;
  onChangePreserveOriginalQuality: (val: boolean) => void;
  altText?: string;
  onChangeAltText?: (val: string) => void;

  audioLabel?: string;
  onOpenSoundStudio?: () => void;

  onSaveDraft: () => void;
  hasSavedDraft?: boolean;
  onLoadDraft?: () => void;

  onPost: () => void;
  isPublishing: boolean;
  uploadPercent: number;
  errorMsg?: string | null;
}

const SUGGESTED_LOCATIONS = [
  'Kuakata Tourism Park',
  'কুয়াকাটা সুন্দরবন কুয়াকাটা',
  "Cox's Bazar Sea Beach",
  'Dhaka, Bangladesh',
  'Sylhet Tea Garden',
  'Sajek Valley',
  'Chittagong, Bangladesh',
];

const QUICK_HASHTAGS = [
  '#SocialCity',
  '#Trending',
  '#Viral',
  '#Reels',
  '#Bangladesh',
  '#Explore',
  '#ForYou',
];

export const TikTokPublishDetailsView: React.FC<TikTokPublishDetailsViewProps> = ({
  mode,
  coverSrc,
  videoPreviewSrc,
  filterClass = '',
  videoFit = 'contain',
  textOverlays = [],
  stickerOverlays = [],
  drawStrokes = [],
  extraMediaThumbs = [],
  onSelectExtraThumb,
  onBack,
  onEditCover,
  onAddMedia,
  canAddMoreMedia = true,
  title,
  onChangeTitle,
  caption,
  onChangeCaption,
  location,
  onChangeLocation,
  externalLink,
  onChangeExternalLink,
  externalLinkTitle,
  onChangeExternalLinkTitle,
  isPromotional,
  onChangeIsPromotional,
  isAiGenerated,
  onChangeIsAiGenerated,
  audience,
  onChangeAudience,
  taggedPeople,
  onChangeTaggedPeople,
  allowComments = true,
  onChangeAllowComments,
  hideLikesCount = false,
  onChangeHideLikesCount,
  allowSharing = true,
  onChangeAllowSharing,
  preserveOriginalQuality,
  onChangePreserveOriginalQuality,
  altText = '',
  onChangeAltText,
  audioLabel,
  onOpenSoundStudio,
  onSaveDraft,
  hasSavedDraft = false,
  onLoadDraft,
  onPost,
  isPublishing,
  uploadPercent,
  errorMsg,
}) => {
  const [showHashtagBar, setShowHashtagBar] = useState(false);
  const [showMentionDrawer, setShowMentionDrawer] = useState(false);
  const [isExpandedEditor, setIsExpandedEditor] = useState(false);
  const [showLocationInfo, setShowLocationInfo] = useState(false);
  const [activeSheet, setActiveSheet] = useState<
    null | 'preview' | 'disclosure' | 'location' | 'link' | 'audience' | 'more'
  >(null);
  const [customLocationInput, setCustomLocationInput] = useState(location);
  const [draftLinkUrl, setDraftLinkUrl] = useState(externalLink);
  const [draftLinkTitle, setDraftLinkTitle] = useState(externalLinkTitle);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const showTempNote = (msg: string) => {
    setStatusNote(msg);
    setTimeout(() => setStatusNote(null), 2600);
  };

  const audienceLabelMap = {
    public: 'Everyone can view this post',
    followers: 'Followers can view this post',
    close_friends: 'Close Friends only',
    private: 'Only you can view this post',
  };

  const AudienceIcon =
    audience === 'public'
      ? Globe
      : audience === 'followers'
      ? Users
      : audience === 'close_friends'
      ? Star
      : Lock;

  const handleSmartCaptionEnhance = () => {
    const cleanTitle = title.trim();
    const hasHash = /#\S+/.test(caption);
    const additions: string[] = [];
    if (!caption.trim() && cleanTitle) {
      additions.push(cleanTitle);
    }
    if (!hasHash) {
      additions.push(mode === 'video' ? '#Reels #Trending #SocialCity' : '#SocialCity #Explore');
    } else if (!caption.includes('#ForYou')) {
      additions.push('#ForYou');
    }
    if (additions.length > 0) {
      onChangeCaption(caption.trim() ? `${caption.trim()} ${additions.join(' ')}` : additions.join(' '));
      showTempNote('ক্যাপশন ও ট্যাগ সাজানো হয়েছে');
    } else {
      showTempNote('ক্যাপশনটি ইতিমধ্যেই প্রস্তুত');
    }
  };

  const disclosureSummary = isPromotional
    ? 'Promotional'
    : isAiGenerated
    ? 'AI-generated'
    : '';

  return (
    <div className="relative flex flex-col h-full bg-white dark:bg-black text-neutral-950 dark:text-white select-none">
      {/* Top Bar: Back Chevron + Preview */}
      <div className="h-14 px-3 flex items-center justify-between shrink-0 bg-white dark:bg-black">
        <button
          type="button"
          onClick={onBack}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
          aria-label="Back"
        >
          <ChevronLeft size={25} strokeWidth={2.2} />
        </button>

        {hasSavedDraft && onLoadDraft && (
          <button
            type="button"
            onClick={() => {
              onLoadDraft();
              showTempNote('সেভ করা ড্রাফট লোড করা হয়েছে');
            }}
            className="px-3 py-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 text-xs font-semibold text-neutral-700 dark:text-neutral-200 cursor-pointer"
          >
            Load Draft
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveSheet('preview')}
          className="min-h-[44px] px-3 flex items-center justify-center text-sm font-bold text-neutral-950 dark:text-white hover:opacity-75 cursor-pointer"
        >
          Preview
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto no-scrollbar px-4 pb-6">
        {errorMsg && (
          <div className="mb-3 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between text-xs text-rose-600 dark:text-rose-400 font-semibold">
            <span className="flex-1 pr-2">{errorMsg}</span>
            <button
              type="button"
              onClick={onPost}
              disabled={isPublishing}
              className="px-2.5 py-1 rounded-lg bg-rose-500 text-white text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <RotateCcw size={11} />
              <span>Retry</span>
            </button>
          </div>
        )}

        {statusNote && (
          <div className="mb-3 px-3 py-2 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-black text-xs font-semibold text-center">
            {statusNote}
          </div>
        )}

        {/* Top Media Cover Card + Add (+) Card */}
        <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pt-1 pb-4">
          <button
            type="button"
            onClick={onEditCover}
            className="relative w-[92px] h-[112px] rounded-xl overflow-hidden bg-neutral-100 dark:bg-neutral-900 border border-neutral-200/70 dark:border-neutral-800 shrink-0 group cursor-pointer"
          >
            {coverSrc ? (
              <img
                src={coverSrc}
                alt="Cover preview"
                className={`w-full h-full object-cover ${filterClass}`}
              />
            ) : videoPreviewSrc ? (
              <video
                src={videoPreviewSrc}
                muted
                playsInline
                className={`w-full h-full object-cover ${filterClass}`}
              />
            ) : (
              <div className="w-full h-full bg-neutral-200 dark:bg-neutral-800" />
            )}
            <MediaOverlaysLayer
              textOverlays={textOverlays}
              stickerOverlays={stickerOverlays}
              drawStrokes={drawStrokes}
            />
            <span className="absolute top-0 left-0 px-2.5 py-0.5 rounded-br-lg bg-black/55 backdrop-blur-xs text-white text-[11px] font-bold z-20">
              Cover
            </span>
          </button>

          {extraMediaThumbs.map((thumb, idx) => (
            <button
              key={thumb.id}
              type="button"
              onClick={() => onSelectExtraThumb?.(idx + 1)}
              className="relative w-[92px] h-[112px] rounded-xl overflow-hidden bg-neutral-100 dark:bg-neutral-900 border border-neutral-200/70 dark:border-neutral-800 shrink-0 cursor-pointer"
            >
              {thumb.src ? (
                <img src={thumb.src} alt={`Slide ${idx + 2}`} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full bg-neutral-200 dark:bg-neutral-800" />
              )}
            </button>
          ))}

          {canAddMoreMedia && (
            <button
              type="button"
              onClick={onAddMedia}
              className="w-[92px] h-[112px] rounded-xl bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200/70 dark:hover:bg-neutral-800 flex items-center justify-center shrink-0 text-neutral-900 dark:text-white transition-colors cursor-pointer"
              aria-label="Add media"
            >
              <Plus size={26} strokeWidth={2} />
            </button>
          )}
        </div>

        {/* Borderless Catchy Title Input */}
        <div className="border-b border-neutral-200/80 dark:border-neutral-800 pb-2.5">
          <input
            type="text"
            maxLength={120}
            value={title}
            onChange={(e) => onChangeTitle(e.target.value)}
            placeholder="Add a catchy title"
            className="w-full bg-transparent text-[16px] font-bold text-neutral-950 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-hidden"
          />
        </div>

        {/* Borderless Long Description */}
        <div className="pt-2.5">
          <MentionAutocompleteInput
            multiline
            rows={4}
            value={caption}
            onChange={onChangeCaption}
            placeholder="Writing a long description can help get 3x more views on average."
            className="w-full bg-transparent border-0 px-0 py-1 text-[14px] leading-relaxed text-neutral-950 dark:text-white placeholder-neutral-400 dark:placeholder-neutral-500 focus:outline-hidden resize-none min-h-[96px]"
          />
        </div>

        {/* Action Toolbar: [#] [@] [✨] ... [⛶] */}
        <div className="flex items-center justify-between pt-2 pb-4 border-b border-neutral-200/80 dark:border-neutral-800">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setShowHashtagBar((v) => !v);
                setShowMentionDrawer(false);
                if (!caption.endsWith('#')) {
                  onChangeCaption(caption ? `${caption} #` : '#');
                }
              }}
              className="min-w-[44px] min-h-[38px] px-3 rounded-lg bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-900 dark:text-white text-sm font-bold flex items-center justify-center cursor-pointer"
              aria-label="Add hashtag"
            >
              <Hash size={17} />
            </button>

            <button
              type="button"
              onClick={() => {
                setShowMentionDrawer((v) => !v);
                setShowHashtagBar(false);
              }}
              className="min-w-[44px] min-h-[38px] px-3 rounded-lg bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-900 dark:text-white text-sm font-bold flex items-center justify-center cursor-pointer"
              aria-label="Mention user"
            >
              <AtSign size={17} />
            </button>

            <button
              type="button"
              onClick={handleSmartCaptionEnhance}
              className="min-w-[44px] min-h-[38px] px-3 rounded-lg bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-sky-500 dark:text-sky-400 flex items-center justify-center cursor-pointer"
              aria-label="Suggest hashtags"
              title="হ্যাশট্যাগ ও ক্যাপশন সহায়তা"
            >
              <Wand2 size={17} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsExpandedEditor(true)}
            className="min-w-[40px] min-h-[38px] px-2.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200 flex items-center justify-center cursor-pointer"
            aria-label="Expand text editor"
          >
            <Maximize2 size={16} />
          </button>
        </div>

        {/* Inline Hashtag Tray when [#] clicked */}
        {showHashtagBar && (
          <div className="py-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-neutral-200/80 dark:border-neutral-800">
            {QUICK_HASHTAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  const cleaned = caption.endsWith('#') ? caption.slice(0, -1).trimEnd() : caption;
                  onChangeCaption(cleaned ? `${cleaned} ${tag}` : tag);
                }}
                className="px-3 py-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 text-xs font-semibold text-neutral-800 dark:text-neutral-200 shrink-0 cursor-pointer"
              >
                {tag}
              </button>
            ))}
          </div>
        )}

        {/* Inline Tag People Input when [@] clicked */}
        {showMentionDrawer && (
          <div className="py-3 border-b border-neutral-200/80 dark:border-neutral-800 space-y-1.5">
            <span className="text-xs font-bold text-neutral-600 dark:text-neutral-400 block">
              Tag people (@username)
            </span>
            <MentionAutocompleteInput
              tagListMode
              value={taggedPeople}
              onChange={onChangeTaggedPeople}
              placeholder="যেমন: @saimun, @rahim"
              className="w-full px-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-900 text-xs text-neutral-950 dark:text-white placeholder-neutral-500 focus:outline-hidden"
            />
          </div>
        )}

        {/* 5 Clean TikTok Settings Rows */}
        <div className="divide-y divide-neutral-100 dark:divide-neutral-900 pt-1">
          {/* 1. Content disclosure and ads */}
          <button
            type="button"
            onClick={() => setActiveSheet('disclosure')}
            className="w-full min-h-[54px] py-3 flex items-center justify-between text-left cursor-pointer hover:opacity-80"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Clapperboard size={20} className="text-neutral-900 dark:text-white shrink-0" strokeWidth={1.8} />
              <span className="text-[14px] font-semibold text-neutral-950 dark:text-white truncate">
                Content disclosure and ads
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {disclosureSummary && (
                <span className="text-xs font-medium text-neutral-500">{disclosureSummary}</span>
              )}
              <ChevronRight size={18} className="text-neutral-400" />
            </div>
          </button>

          {/* 2. Location + Horizontal Location Suggestion Chips */}
          <div className="py-3 space-y-2.5">
            <div className="flex items-center justify-between min-h-[36px]">
              <button
                type="button"
                onClick={() => {
                  setCustomLocationInput(location);
                  setActiveSheet('location');
                }}
                className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
              >
                <MapPin size={20} className="text-neutral-900 dark:text-white shrink-0" strokeWidth={1.8} />
                <span className="text-[14px] font-semibold text-neutral-950 dark:text-white">
                  Location
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowLocationInfo((v) => !v)}
                className="min-w-[34px] min-h-[34px] flex items-center justify-center text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
                aria-label="Location info"
              >
                <Info size={16} />
              </button>

              <button
                type="button"
                onClick={() => {
                  setCustomLocationInput(location);
                  setActiveSheet('location');
                }}
                className="flex items-center gap-1 text-right max-w-[46%] pl-2 cursor-pointer"
              >
                {location && (
                  <span className="text-xs font-medium text-neutral-600 dark:text-neutral-300 truncate">
                    {location}
                  </span>
                )}
                <ChevronRight size={18} className="text-neutral-400 shrink-0" />
              </button>
            </div>

            {showLocationInfo && (
              <p className="text-[11px] text-neutral-500 pl-8">
                লোকেশন যোগ করলে কাছাকাছি থাকা দর্শকরা সহজেই আপনার পোস্ট বা ভিডিও খুঁজে পাবেন।
              </p>
            )}

            {/* Horizontal Location Suggestion Buttons */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {SUGGESTED_LOCATIONS.map((loc) => {
                const isSelected = location === loc;
                return (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => onChangeLocation(isSelected ? '' : loc)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-[12px] font-medium shrink-0 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-neutral-950 text-white dark:bg-white dark:text-black font-semibold'
                        : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-neutral-800'
                    }`}
                  >
                    {loc}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Add link */}
          <button
            type="button"
            onClick={() => {
              setDraftLinkUrl(externalLink);
              setDraftLinkTitle(externalLinkTitle);
              setActiveSheet('link');
            }}
            className="w-full min-h-[54px] py-3 flex items-center justify-between text-left cursor-pointer hover:opacity-80"
          >
            <div className="flex items-center gap-3 min-w-0">
              <PlusSquare size={20} className="text-neutral-900 dark:text-white shrink-0" strokeWidth={1.8} />
              <span className="text-[14px] font-semibold text-neutral-950 dark:text-white">
                Add link
              </span>
            </div>
            <div className="flex items-center gap-1.5 max-w-[46%] shrink-0">
              {(externalLinkTitle || externalLink) && (
                <span className="text-xs font-medium text-neutral-500 truncate">
                  {externalLinkTitle || externalLink}
                </span>
              )}
              <ChevronRight size={18} className="text-neutral-400 shrink-0" />
            </div>
          </button>

          {/* 4. Audience selector */}
          <button
            type="button"
            onClick={() => setActiveSheet('audience')}
            className="w-full min-h-[54px] py-3 flex items-center justify-between text-left cursor-pointer hover:opacity-80"
          >
            <div className="flex items-center gap-3 min-w-0">
              <AudienceIcon size={20} className="text-neutral-900 dark:text-white shrink-0" strokeWidth={1.8} />
              <span className="text-[14px] font-semibold text-neutral-950 dark:text-white truncate">
                {audienceLabelMap[audience]}
              </span>
            </div>
            <ChevronRight size={18} className="text-neutral-400 shrink-0" />
          </button>

          {/* 5. More options */}
          <button
            type="button"
            onClick={() => setActiveSheet('more')}
            className="w-full min-h-[54px] py-3 flex items-center justify-between text-left cursor-pointer hover:opacity-80"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Settings size={20} className="text-neutral-900 dark:text-white shrink-0" strokeWidth={1.8} />
              <span className="text-[14px] font-semibold text-neutral-950 dark:text-white">
                More options
              </span>
            </div>
            <ChevronRight size={18} className="text-neutral-400 shrink-0" />
          </button>
        </div>
      </div>

      {/* Sticky Bottom Dual Pill Footer: Drafts | Post */}
      <div className="px-4 py-3 pb-safe bg-white dark:bg-black border-t border-neutral-100 dark:border-neutral-900 grid grid-cols-2 gap-3 shrink-0">
        <button
          type="button"
          onClick={() => {
            onSaveDraft();
            showTempNote('ড্রাফট সেভ করা হয়েছে');
          }}
          className="h-11 rounded-full bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-950 dark:text-white text-sm font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform cursor-pointer"
        >
          <Archive size={17} strokeWidth={2} />
          <span>Drafts</span>
        </button>

        <button
          type="button"
          disabled={isPublishing}
          onClick={onPost}
          className="h-11 rounded-full bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 disabled:opacity-50 text-white dark:text-black text-sm font-bold flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition-transform cursor-pointer"
        >
          <ArrowUpCircle size={17} strokeWidth={2.2} />
          <span>{isPublishing ? `${uploadPercent}%` : 'Post'}</span>
        </button>
      </div>

      {/* Expanded Fullscreen Text Editor */}
      {isExpandedEditor && (
        <div className="absolute inset-0 z-30 bg-white dark:bg-black flex flex-col p-4">
          <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
            <span className="text-sm font-bold">Title & Description</span>
            <button
              type="button"
              onClick={() => setIsExpandedEditor(false)}
              className="min-w-[40px] min-h-[40px] rounded-full bg-neutral-100 dark:bg-neutral-900 flex items-center justify-center cursor-pointer"
              aria-label="Minimize"
            >
              <Minimize2 size={17} />
            </button>
          </div>
          <input
            type="text"
            maxLength={120}
            value={title}
            onChange={(e) => onChangeTitle(e.target.value)}
            placeholder="Add a catchy title"
            className="w-full py-3 bg-transparent text-base font-bold border-b border-neutral-200 dark:border-neutral-800 focus:outline-hidden"
          />
          <textarea
            value={caption}
            onChange={(e) => onChangeCaption(e.target.value)}
            placeholder="Writing a long description can help get 3x more views on average."
            className="flex-1 w-full py-3 bg-transparent text-sm leading-relaxed focus:outline-hidden resize-none"
          />
          <button
            type="button"
            onClick={() => setIsExpandedEditor(false)}
            className="h-11 w-full rounded-full bg-neutral-950 dark:bg-white text-white dark:text-black text-sm font-bold cursor-pointer"
          >
            Done
          </button>
        </div>
      )}

      {/* Interactive Modal Sheets for Preview, Disclosure, Location, Link, Audience, More Options */}
      {activeSheet && (
        <div
          className="absolute inset-0 z-40 bg-black/60 backdrop-blur-xs flex items-end justify-center"
          onClick={() => setActiveSheet(null)}
        >
          <div
            className="w-full max-h-[82%] bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white rounded-t-3xl border-t border-neutral-200 dark:border-neutral-800 overflow-y-auto no-scrollbar p-4 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-neutral-300 dark:bg-neutral-700 rounded-full mx-auto" />

            {activeSheet === 'preview' && (
              <div className="space-y-3 pb-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold">Post Preview</h3>
                  <button
                    type="button"
                    onClick={() => setActiveSheet(null)}
                    className="p-2 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>
                <div className="relative w-full aspect-[9/14] max-h-[380px] rounded-2xl overflow-hidden bg-black flex items-center justify-center">
                  {videoPreviewSrc ? (
                    <video
                      src={videoPreviewSrc}
                      controls
                      playsInline
                      className={`w-full h-full ${videoFit === 'cover' ? 'object-cover' : 'object-contain'} ${filterClass}`}
                    />
                  ) : coverSrc ? (
                    <img
                      src={coverSrc}
                      alt="Preview"
                      className={`w-full h-full object-contain ${filterClass}`}
                    />
                  ) : null}
                  <MediaOverlaysLayer
                    textOverlays={textOverlays}
                    stickerOverlays={stickerOverlays}
                    drawStrokes={drawStrokes}
                  />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3.5 bg-gradient-to-t from-black/85 via-black/40 to-transparent text-white space-y-1">
                    {title.trim() && <p className="text-sm font-extrabold">{title}</p>}
                    {caption.trim() && (
                      <p className="text-xs text-white/90 line-clamp-2">{caption}</p>
                    )}
                    <div className="flex items-center gap-3 text-[11px] text-white/75 pt-0.5">
                      {location && <span>{location}</span>}
                      {isPromotional && <span>Promotional content</span>}
                      {externalLinkTitle && <span>{externalLinkTitle}</span>}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeSheet === 'disclosure' && (
              <div className="space-y-4 pb-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold">Content disclosure and ads</h3>
                  <button
                    type="button"
                    onClick={() => setActiveSheet(null)}
                    className="p-2 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>
                <div className="flex items-center justify-between py-2">
                  <div className="pr-3">
                    <p className="text-xs font-bold">Promotional / Branded content</p>
                    <p className="text-[11px] text-neutral-500">
                      বিজ্ঞাপন বা স্পন্সরড কন্টেন্ট হলে এটি চালু করুন
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onChangeIsPromotional(!isPromotional)}
                    className={`w-11 h-6 rounded-full transition-colors relative shrink-0 cursor-pointer ${
                      isPromotional ? 'bg-neutral-950 dark:bg-white' : 'bg-neutral-300 dark:bg-neutral-700'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full transition-transform ${
                        isPromotional ? 'translate-x-5 bg-white dark:bg-black' : 'translate-x-0.5 bg-white'
                      }`}
                    />
                  </button>
                </div>
                <div className="flex items-center justify-between py-2">
                  <div className="pr-3">
                    <p className="text-xs font-bold">AI-generated content</p>
                    <p className="text-[11px] text-neutral-500">
                      এডিটেড বা AI দিয়ে তৈরি মিডিয়া হলে লেবেল দেখান
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onChangeIsAiGenerated(!isAiGenerated)}
                    className={`w-11 h-6 rounded-full transition-colors relative shrink-0 cursor-pointer ${
                      isAiGenerated ? 'bg-neutral-950 dark:bg-white' : 'bg-neutral-300 dark:bg-neutral-700'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full transition-transform ${
                        isAiGenerated ? 'translate-x-5 bg-white dark:bg-black' : 'translate-x-0.5 bg-white'
                      }`}
                    />
                  </button>
                </div>
              </div>
            )}

            {activeSheet === 'location' && (
              <div className="space-y-3 pb-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold">Add location</h3>
                  <button
                    type="button"
                    onClick={() => setActiveSheet(null)}
                    className="p-2 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>
                <input
                  type="text"
                  value={customLocationInput}
                  onChange={(e) => setCustomLocationInput(e.target.value)}
                  placeholder="লোকেশন সার্চ বা টাইপ করুন..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 text-xs focus:outline-hidden"
                />
                <div className="flex flex-wrap gap-2">
                  {SUGGESTED_LOCATIONS.map((loc) => (
                    <button
                      key={loc}
                      type="button"
                      onClick={() => {
                        onChangeLocation(loc);
                        setActiveSheet(null);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 text-xs font-medium cursor-pointer"
                    >
                      {loc}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 pt-1">
                  {location && (
                    <button
                      type="button"
                      onClick={() => {
                        onChangeLocation('');
                        setActiveSheet(null);
                      }}
                      className="flex-1 h-10 rounded-full bg-neutral-100 dark:bg-neutral-900 text-xs font-bold text-rose-500 cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onChangeLocation(customLocationInput.trim());
                      setActiveSheet(null);
                    }}
                    className="flex-1 h-10 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-black text-xs font-bold cursor-pointer"
                  >
                    Save Location
                  </button>
                </div>
              </div>
            )}

            {activeSheet === 'link' && (
              <div className="space-y-3 pb-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold flex items-center gap-1.5">
                    <ExternalLink size={15} />
                    <span>Add link</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveSheet(null)}
                    className="p-2 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>
                <input
                  type="url"
                  value={draftLinkUrl}
                  onChange={(e) => setDraftLinkUrl(e.target.value)}
                  placeholder="https://example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 text-xs focus:outline-hidden"
                />
                <input
                  type="text"
                  maxLength={50}
                  value={draftLinkTitle}
                  onChange={(e) => setDraftLinkTitle(e.target.value)}
                  placeholder="লিংকের নাম (যেমন: Watch Full Video)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 text-xs focus:outline-hidden"
                />
                <div className="flex items-center gap-2 pt-1">
                  {externalLink && (
                    <button
                      type="button"
                      onClick={() => {
                        onChangeExternalLink('');
                        onChangeExternalLinkTitle('');
                        setActiveSheet(null);
                      }}
                      className="flex-1 h-10 rounded-full bg-neutral-100 dark:bg-neutral-900 text-xs font-bold text-rose-500 cursor-pointer"
                    >
                      Remove Link
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const raw = draftLinkUrl.trim();
                      if (!raw) {
                        onChangeExternalLink('');
                        onChangeExternalLinkTitle('');
                        setActiveSheet(null);
                        return;
                      }
                      const safeUrl = sanitizeExternalUrl(raw);
                      if (!safeUrl) {
                        onChangeExternalLink('');
                        onChangeExternalLinkTitle('');
                        setActiveSheet(null);
                        return;
                      }
                      onChangeExternalLink(safeUrl);
                      onChangeExternalLinkTitle(draftLinkTitle.trim());
                      setActiveSheet(null);
                    }}
                    className="flex-1 h-10 rounded-full bg-neutral-950 dark:bg-white text-white dark:text-black text-xs font-bold cursor-pointer"
                  >
                    Save Link
                  </button>
                </div>
              </div>
            )}

            {activeSheet === 'audience' && (
              <div className="space-y-2 pb-2">
                <div className="flex items-center justify-between pb-1">
                  <h3 className="text-sm font-extrabold">Who can view this post</h3>
                  <button
                    type="button"
                    onClick={() => setActiveSheet(null)}
                    className="p-2 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>
                {(
                  [
                    { id: 'public', label: 'Everyone', sub: 'সবার জন্য উন্মুক্ত', icon: Globe },
                    { id: 'followers', label: 'Followers', sub: 'শুধু আপনার ফলোয়াররা', icon: Users },
                    { id: 'close_friends', label: 'Close Friends', sub: 'ক্লোজ ফ্রেন্ডস তালিকা', icon: Star },
                    { id: 'private', label: 'Only you', sub: 'শুধুমাত্র আপনি দেখতে পাবেন', icon: Lock },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = audience === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        onChangeAudience(opt.id);
                        setActiveSheet(null);
                      }}
                      className="w-full min-h-[52px] px-3 py-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-900 flex items-center justify-between text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <Icon size={18} />
                        <div>
                          <p className="text-xs font-bold">{opt.label}</p>
                          <p className="text-[11px] text-neutral-500">{opt.sub}</p>
                        </div>
                      </div>
                      {active && <Check size={17} className="text-neutral-950 dark:text-white" />}
                    </button>
                  );
                })}
              </div>
            )}

            {activeSheet === 'more' && (
              <div className="space-y-3.5 pb-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold">More options</h3>
                  <button
                    type="button"
                    onClick={() => setActiveSheet(null)}
                    className="p-2 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>

                {onOpenSoundStudio && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSheet(null);
                      onOpenSoundStudio();
                    }}
                    className="w-full p-3 rounded-xl bg-neutral-100 dark:bg-neutral-900 flex items-center justify-between cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <Music size={16} />
                      <div className="text-left">
                        <p className="text-xs font-bold">{audioLabel || 'Original Audio'}</p>
                        <p className="text-[10px] text-neutral-500">সাউন্ড পরিবর্তন বা ভয়েস যোগ করুন</p>
                      </div>
                    </div>
                    <ChevronRight size={16} className="text-neutral-400" />
                  </button>
                )}

                {onChangeAllowComments && (
                  <div className="flex items-center justify-between py-1">
                    <span className="text-xs font-bold">Allow comments</span>
                    <button
                      type="button"
                      onClick={() => onChangeAllowComments(!allowComments)}
                      className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                        allowComments ? 'bg-neutral-950 dark:bg-white' : 'bg-neutral-300 dark:bg-neutral-700'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full transition-transform ${
                          allowComments ? 'translate-x-5 bg-white dark:bg-black' : 'translate-x-0.5 bg-white'
                        }`}
                      />
                    </button>
                  </div>
                )}

                {onChangeHideLikesCount && (
                  <div className="flex items-center justify-between py-1">
                    <span className="text-xs font-bold">Hide likes count</span>
                    <button
                      type="button"
                      onClick={() => onChangeHideLikesCount(!hideLikesCount)}
                      className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                        hideLikesCount ? 'bg-neutral-950 dark:bg-white' : 'bg-neutral-300 dark:bg-neutral-700'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full transition-transform ${
                          hideLikesCount ? 'translate-x-5 bg-white dark:bg-black' : 'translate-x-0.5 bg-white'
                        }`}
                      />
                    </button>
                  </div>
                )}

                {onChangeAllowSharing && (
                  <div className="flex items-center justify-between py-1">
                    <span className="text-xs font-bold">Allow sharing</span>
                    <button
                      type="button"
                      onClick={() => onChangeAllowSharing(!allowSharing)}
                      className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                        allowSharing ? 'bg-neutral-950 dark:bg-white' : 'bg-neutral-300 dark:bg-neutral-700'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full transition-transform ${
                          allowSharing ? 'translate-x-5 bg-white dark:bg-black' : 'translate-x-0.5 bg-white'
                        }`}
                      />
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between py-1">
                  <div>
                    <p className="text-xs font-bold">Allow high-quality uploads</p>
                    <p className="text-[10px] text-neutral-500">অরিজিনাল রেজোলিউশন সংরক্ষণ করুন</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onChangePreserveOriginalQuality(!preserveOriginalQuality)}
                    className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer ${
                      preserveOriginalQuality ? 'bg-neutral-950 dark:bg-white' : 'bg-neutral-300 dark:bg-neutral-700'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full transition-transform ${
                        preserveOriginalQuality ? 'translate-x-5 bg-white dark:bg-black' : 'translate-x-0.5 bg-white'
                      }`}
                    />
                  </button>
                </div>

                {onChangeAltText && (
                  <div className="space-y-1 pt-1">
                    <span className="text-[11px] font-bold text-neutral-500">Alt Text</span>
                    <input
                      type="text"
                      value={altText}
                      onChange={(e) => onChangeAltText(e.target.value)}
                      placeholder="ছবির বিবরণ (Alt text)..."
                      className="w-full px-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-900 text-xs focus:outline-hidden"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
