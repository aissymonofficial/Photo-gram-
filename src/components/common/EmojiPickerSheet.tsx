import React, { useState, useMemo } from 'react';
import {
  Search,
  Clock,
  Smile,
  Users,
  PawPrint,
  Utensils,
  Trophy,
  Plane,
  Lightbulb,
  Heart,
  Flag,
  X,
} from 'lucide-react';

interface EmojiPickerSheetProps {
  isOpen: boolean;
  onSelect: (emoji: string) => void;
  onClose?: () => void;
  expanded?: boolean;
  className?: string;
}

interface EmojiEntry {
  char: string;
  keywords: string;
}

const RECENT_STORAGE_KEY = 'sc_recent_emojis';

type EmojiCategoryId =
  | 'recent'
  | 'smileys'
  | 'people'
  | 'animals'
  | 'food'
  | 'activities'
  | 'travel'
  | 'objects'
  | 'symbols'
  | 'flags';

const EMOJI_CATEGORIES: {
  id: EmojiCategoryId;
  label: string;
  icon: React.FC<{ size?: number }>;
  items: EmojiEntry[];
}[] = [
  {
    id: 'recent',
    label: 'Recent',
    icon: Clock,
    items: [],
  },
  {
    id: 'smileys',
    label: 'Smileys',
    icon: Smile,
    items: [
      { char: '😀', keywords: 'smile happy grin' },
      { char: '😃', keywords: 'smile bright happy' },
      { char: '😄', keywords: 'grin happy laugh' },
      { char: '😁', keywords: 'grin smile teeth happy' },
      { char: '😆', keywords: 'laugh squint haha' },
      { char: '😅', keywords: 'sweat laugh relief' },
      { char: '🤣', keywords: 'rofl laugh funny lol' },
      { char: '😂', keywords: 'laugh cry funny lol haha' },
      { char: '🙂', keywords: 'slight smile gentle' },
      { char: '🙃', keywords: 'upside down playful' },
      { char: '🫠', keywords: 'melting shy hot' },
      { char: '😉', keywords: 'wink flirt playful' },
      { char: '😊', keywords: 'blush smile warm cute' },
      { char: '😇', keywords: 'angel innocent bless' },
      { char: '🥰', keywords: 'love heart face adore' },
      { char: '😍', keywords: 'love eyes heart crush' },
      { char: '🤩', keywords: 'star wow amazed excited' },
      { char: '😘', keywords: 'kiss love heart' },
      { char: '😗', keywords: 'kiss cute' },
      { char: '☺️', keywords: 'blush cozy smile' },
      { char: '😚', keywords: 'kiss closed eyes' },
      { char: '🥹', keywords: 'holding back tears touched cute' },
      { char: '😋', keywords: 'yum delicious tasty' },
      { char: '😛', keywords: 'tongue playful' },
      { char: '😜', keywords: 'wink tongue playful' },
      { char: '🤪', keywords: 'crazy zany fun' },
      { char: '😝', keywords: 'tongue squint' },
      { char: '🤑', keywords: 'money rich dollar' },
      { char: '🤗', keywords: 'hug warm open hands' },
      { char: '🤭', keywords: 'giggle oops hand mouth' },
      { char: '🫢', keywords: 'gasp shock' },
      { char: '🫡', keywords: 'salute respect sir' },
      { char: '🤫', keywords: 'shh quiet secret' },
      { char: '🤔', keywords: 'think hmm question' },
      { char: '🤐', keywords: 'zipper mouth secret' },
      { char: '🤨', keywords: 'suspicious eyebrow' },
      { char: '😐', keywords: 'neutral blank' },
      { char: '😑', keywords: 'expressionless' },
      { char: '😶', keywords: 'silent no mouth' },
      { char: '😏', keywords: 'smirk cool' },
      { char: '😒', keywords: 'unamused side eye' },
      { char: '🙄', keywords: 'eyeroll whatever' },
      { char: '😬', keywords: 'grimace awkward' },
      { char: '😮‍💨', keywords: 'exhale relief sigh' },
      { char: '😌', keywords: 'calm peace relief' },
      { char: '😔', keywords: 'sad sorry down' },
      { char: '😪', keywords: 'sleepy tear' },
      { char: '🤤', keywords: 'drool want tasty' },
      { char: '😴', keywords: 'sleep tired night' },
      { char: '😷', keywords: 'mask sick health' },
      { char: '🤒', keywords: 'fever sick thermometer' },
      { char: '🤕', keywords: 'hurt bandage' },
      { char: '🥶', keywords: 'cold freezing ice' },
      { char: '🥵', keywords: 'hot sweat spicy' },
      { char: '😵‍💫', keywords: 'dizzy spiral shock' },
      { char: '🤯', keywords: 'mindblown shock wow' },
      { char: '🤠', keywords: 'cowboy hat' },
      { char: '🥳', keywords: 'party celebrate birthday' },
      { char: '😎', keywords: 'cool sunglasses swag' },
      { char: '🤓', keywords: 'nerd glasses smart' },
      { char: '🧐', keywords: 'monocle inspect' },
      { char: '😕', keywords: 'confused' },
      { char: '😟', keywords: 'worried concern' },
      { char: '😮', keywords: 'wow shock surprised' },
      { char: '😯', keywords: 'hushed amazed' },
      { char: '😲', keywords: 'astonished shock' },
      { char: '😳', keywords: 'flushed shy oops' },
      { char: '🥺', keywords: 'please cute puppy eyes' },
      { char: '😦', keywords: 'frown' },
      { char: '😰', keywords: 'anxious sweat' },
      { char: '😥', keywords: 'disappointed relief' },
      { char: '😢', keywords: 'cry sad tear' },
      { char: '😭', keywords: 'sob cry sad emotional' },
      { char: '😱', keywords: 'scream shock omg' },
      { char: '😤', keywords: 'proud mad huff' },
      { char: '😡', keywords: 'angry rage mad' },
      { char: '🤬', keywords: 'cursing mad' },
      { char: '😈', keywords: 'devil playful smirk' },
      { char: '💀', keywords: 'skull dead funny' },
      { char: '🤡', keywords: 'clown joke' },
      { char: '👻', keywords: 'ghost boo' },
    ],
  },
  {
    id: 'people',
    label: 'People',
    icon: Users,
    items: [
      { char: '👋', keywords: 'wave hi hello bye' },
      { char: '🤚', keywords: 'raised back hand' },
      { char: '🖐️', keywords: 'hand five' },
      { char: '✋', keywords: 'stop hand' },
      { char: '👌', keywords: 'ok perfect nice' },
      { char: '🤌', keywords: 'chef kiss perfect' },
      { char: '🤏', keywords: 'pinch tiny little' },
      { char: '✌️', keywords: 'peace victory two' },
      { char: '🤞', keywords: 'fingers crossed luck' },
      { char: '🫰', keywords: 'finger heart snap love' },
      { char: '🤟', keywords: 'love you hand' },
      { char: '🤘', keywords: 'rock metal' },
      { char: '🤙', keywords: 'call me chill' },
      { char: '👈', keywords: 'point left' },
      { char: '👉', keywords: 'point right' },
      { char: '👆', keywords: 'point up' },
      { char: '👇', keywords: 'point down' },
      { char: '👍', keywords: 'thumbs up like ok good' },
      { char: '👎', keywords: 'thumbs down dislike' },
      { char: '✊', keywords: 'fist power' },
      { char: '👊', keywords: 'fist bump punch' },
      { char: '👏', keywords: 'clap bravo congrats' },
      { char: '🙌', keywords: 'hands praise celebrate' },
      { char: '🫶', keywords: 'heart hands love' },
      { char: '👐', keywords: 'open hands' },
      { char: '🤝', keywords: 'handshake deal agree' },
      { char: '🙏', keywords: 'pray please thanks namaste' },
      { char: '💪', keywords: 'strong muscle gym power' },
      { char: '👀', keywords: 'eyes look watch' },
      { char: '🫂', keywords: 'hug people care' },
      { char: '🙋', keywords: 'raise hand person' },
      { char: '🙇', keywords: 'bow respect thanks' },
      { char: '🤦', keywords: 'facepalm oops' },
      { char: '🤷', keywords: 'shrug dunno' },
      { char: '💃', keywords: 'dance girl party' },
      { char: '🕺', keywords: 'dance man party' },
    ],
  },
  {
    id: 'animals',
    label: 'Animals',
    icon: PawPrint,
    items: [
      { char: '🐶', keywords: 'dog puppy pet' },
      { char: '🐱', keywords: 'cat kitty pet' },
      { char: '😻', keywords: 'heart cat cute' },
      { char: '🐭', keywords: 'mouse cute' },
      { char: '🐰', keywords: 'rabbit bunny' },
      { char: '🦊', keywords: 'fox' },
      { char: '🐻', keywords: 'bear' },
      { char: '🐼', keywords: 'panda cute bear' },
      { char: '🐯', keywords: 'tiger royal bengal' },
      { char: '🦁', keywords: 'lion king wild' },
      { char: '🐸', keywords: 'frog' },
      { char: '🐵', keywords: 'monkey' },
      { char: '🙈', keywords: 'see no evil monkey shy' },
      { char: '🦅', keywords: 'eagle bird fly' },
      { char: '🕊️', keywords: 'dove peace bird' },
      { char: '🦋', keywords: 'butterfly nature' },
      { char: '🐝', keywords: 'bee honey' },
      { char: '🐬', keywords: 'dolphin sea' },
      { char: '🌸', keywords: 'blossom flower spring' },
      { char: '🌹', keywords: 'rose flower love' },
      { char: '🌺', keywords: 'hibiscus flower' },
      { char: '🌻', keywords: 'sunflower bright' },
      { char: '🌷', keywords: 'tulip flower' },
      { char: '💐', keywords: 'bouquet flowers' },
      { char: '🌿', keywords: 'leaf nature green' },
      { char: '🍀', keywords: 'clover luck' },
      { char: '🌴', keywords: 'palm tree beach' },
      { char: '🌊', keywords: 'ocean wave sea' },
      { char: '🌙', keywords: 'moon night eid' },
      { char: '⭐', keywords: 'star glow' },
      { char: '☀️', keywords: 'sun bright morning' },
      { char: '🌈', keywords: 'rainbow sky' },
    ],
  },
  {
    id: 'food',
    label: 'Food',
    icon: Utensils,
    items: [
      { char: '☕', keywords: 'coffee tea morning' },
      { char: '🍵', keywords: 'tea chai green' },
      { char: '🧋', keywords: 'boba bubble tea' },
      { char: '🥤', keywords: 'drink soda juice' },
      { char: '🍕', keywords: 'pizza food slice' },
      { char: '🍔', keywords: 'burger fastfood' },
      { char: '🍟', keywords: 'fries snack' },
      { char: '🌭', keywords: 'hotdog' },
      { char: '🌮', keywords: 'taco' },
      { char: '🍜', keywords: 'noodles ramen soup' },
      { char: '🍝', keywords: 'pasta spaghetti' },
      { char: '🍛', keywords: 'curry rice biryani' },
      { char: '🍣', keywords: 'sushi food' },
      { char: '🍗', keywords: 'chicken drumstick' },
      { char: '🍿', keywords: 'popcorn movie' },
      { char: '🍰', keywords: 'cake dessert sweet' },
      { char: '🎂', keywords: 'birthday cake party' },
      { char: '🧁', keywords: 'cupcake sweet' },
      { char: '🍦', keywords: 'ice cream dessert' },
      { char: '🍩', keywords: 'donut sweet' },
      { char: '🍫', keywords: 'chocolate candy' },
      { char: '🍪', keywords: 'cookie' },
      { char: '🥭', keywords: 'mango fruit' },
      { char: '🍉', keywords: 'watermelon summer fruit' },
      { char: '🍓', keywords: 'strawberry fruit berry' },
      { char: '🍒', keywords: 'cherry fruit' },
      { char: '🍇', keywords: 'grapes fruit' },
      { char: '🍍', keywords: 'pineapple fruit' },
    ],
  },
  {
    id: 'activities',
    label: 'Activities',
    icon: Trophy,
    items: [
      { char: '🎉', keywords: 'party popper congrats' },
      { char: '🎊', keywords: 'confetti celebrate' },
      { char: '🎆', keywords: 'fireworks celebrate' },
      { char: '🎇', keywords: 'sparkler night' },
      { char: '🎈', keywords: 'balloon party' },
      { char: '🎁', keywords: 'gift present box' },
      { char: '🏆', keywords: 'trophy winner champion' },
      { char: '🥇', keywords: 'gold medal first win' },
      { char: '🥈', keywords: 'silver medal' },
      { char: '🏅', keywords: 'medal winner' },
      { char: '⚽', keywords: 'football soccer sport' },
      { char: '🏏', keywords: 'cricket bat ball sport' },
      { char: '🏀', keywords: 'basketball sport' },
      { char: '🎮', keywords: 'gaming video game' },
      { char: '🕹️', keywords: 'joystick game' },
      { char: '🎲', keywords: 'dice luck' },
      { char: '🎵', keywords: 'music song sound' },
      { char: '🎶', keywords: 'notes music melody' },
      { char: '🎸', keywords: 'guitar band music' },
      { char: '🎤', keywords: 'mic singing karaoke' },
      { char: '🎬', keywords: 'reel movie film action' },
      { char: '🎨', keywords: 'art paint design' },
      { char: '🎯', keywords: 'target goal bullseye' },
      { char: '🎭', keywords: 'drama theater' },
    ],
  },
  {
    id: 'travel',
    label: 'Travel',
    icon: Plane,
    items: [
      { char: '✈️', keywords: 'plane flight travel' },
      { char: '🚀', keywords: 'rocket launch space' },
      { char: '🚗', keywords: 'car drive road' },
      { char: '🏎️', keywords: 'race car fast' },
      { char: '🏍️', keywords: 'motorcycle bike ride' },
      { char: '🚲', keywords: 'bicycle cycle' },
      { char: '🚆', keywords: 'train metro rail' },
      { char: '⛵', keywords: 'boat sail river' },
      { char: '🏖️', keywords: 'beach sea cox' },
      { char: '🏝️', keywords: 'island vacation' },
      { char: '🏔️', keywords: 'mountain hill view' },
      { char: '🏙️', keywords: 'city skyline urban' },
      { char: '🕌', keywords: 'mosque eid architecture' },
      { char: '🏕️', keywords: 'camping tent night' },
      { char: '🗺️', keywords: 'map world explore' },
      { char: '📍', keywords: 'pin location place' },
      { char: '🧭', keywords: 'compass explore' },
      { char: '🌅', keywords: 'sunrise sunset view' },
      { char: '🌆', keywords: 'city dusk sunset' },
      { char: '🌌', keywords: 'milky way galaxy night' },
    ],
  },
  {
    id: 'objects',
    label: 'Objects',
    icon: Lightbulb,
    items: [
      { char: '📸', keywords: 'camera photo snap' },
      { char: '📷', keywords: 'camera photo' },
      { char: '🎥', keywords: 'video camera film' },
      { char: '📱', keywords: 'phone mobile smartphone' },
      { char: '💻', keywords: 'laptop computer work' },
      { char: '🎧', keywords: 'headphones audio music' },
      { char: '🎙️', keywords: 'studio mic podcast' },
      { char: '⌚', keywords: 'watch time clock' },
      { char: '💡', keywords: 'idea bulb light' },
      { char: '📚', keywords: 'books study read' },
      { char: '💎', keywords: 'diamond gem luxury' },
      { char: '👑', keywords: 'crown king queen vip royal' },
      { char: '💰', keywords: 'money cash bag' },
      { char: '💵', keywords: 'cash dollar money' },
      { char: '🔒', keywords: 'lock privacy secure' },
      { char: '🔑', keywords: 'key access unlock' },
      { char: '🔔', keywords: 'bell notification alert' },
      { char: '🕯️', keywords: 'candle light warm' },
      { char: '🪞', keywords: 'mirror' },
      { char: '🪄', keywords: 'magic wand' },
    ],
  },
  {
    id: 'symbols',
    label: 'Symbols',
    icon: Heart,
    items: [
      { char: '❤️', keywords: 'red heart love' },
      { char: '🩷', keywords: 'pink heart cute' },
      { char: '🧡', keywords: 'orange heart' },
      { char: '💛', keywords: 'gold yellow heart' },
      { char: '💚', keywords: 'green heart' },
      { char: '🩵', keywords: 'light blue heart' },
      { char: '💙', keywords: 'blue heart' },
      { char: '💜', keywords: 'purple heart' },
      { char: '🖤', keywords: 'black heart' },
      { char: '🩶', keywords: 'grey silver heart' },
      { char: '🤍', keywords: 'white heart pure' },
      { char: '🤎', keywords: 'brown heart' },
      { char: '💖', keywords: 'sparkle heart love' },
      { char: '💗', keywords: 'growing heart' },
      { char: '💓', keywords: 'beating heart' },
      { char: '💞', keywords: 'revolving hearts' },
      { char: '💕', keywords: 'two hearts love' },
      { char: '💘', keywords: 'arrow heart love' },
      { char: '💝', keywords: 'ribbon heart gift' },
      { char: '❤️‍🔥', keywords: 'fire heart passion' },
      { char: '❤️‍🩹', keywords: 'mending heart' },
      { char: '💔', keywords: 'broken heart sad' },
      { char: '💋', keywords: 'kiss lips mark' },
      { char: '🔥', keywords: 'fire lit hot amazing' },
      { char: '✨', keywords: 'sparkle magic shine' },
      { char: '⚡', keywords: 'lightning bolt fast' },
      { char: '💥', keywords: 'boom explosion' },
      { char: '💫', keywords: 'dizzy star' },
      { char: '💯', keywords: '100 hundred perfect' },
      { char: '✅', keywords: 'check verified done' },
      { char: '♾️', keywords: 'infinity forever' },
    ],
  },
  {
    id: 'flags',
    label: 'Flags',
    icon: Flag,
    items: [
      { char: '🇧🇩', keywords: 'bangladesh bd dhaka' },
      { char: '🇸🇦', keywords: 'saudi arabia ksa' },
      { char: '🇦🇪', keywords: 'uae dubai emirates' },
      { char: '🇵🇸', keywords: 'palestine flag' },
      { char: '🇮🇳', keywords: 'india flag' },
      { char: '🇵🇰', keywords: 'pakistan flag' },
      { char: '🇹🇷', keywords: 'turkey turkiye flag' },
      { char: '🇲🇾', keywords: 'malaysia flag' },
      { char: '🇮🇩', keywords: 'indonesia flag' },
      { char: '🇶🇦', keywords: 'qatar flag' },
      { char: '🇺🇸', keywords: 'usa america flag' },
      { char: '🇬🇧', keywords: 'uk britain england' },
      { char: '🇨🇦', keywords: 'canada flag' },
      { char: '🇦🇺', keywords: 'australia flag' },
      { char: '🇯🇵', keywords: 'japan flag' },
      { char: '🇰🇷', keywords: 'korea south flag' },
      { char: '🇩🇪', keywords: 'germany flag' },
      { char: '🇫🇷', keywords: 'france flag' },
      { char: '🇮🇹', keywords: 'italy flag' },
      { char: '🇪🇸', keywords: 'spain flag' },
      { char: '🇧🇷', keywords: 'brazil flag' },
      { char: '🇦🇷', keywords: 'argentina flag' },
      { char: '🇵🇹', keywords: 'portugal flag' },
      { char: '🏁', keywords: 'finish racing flag' },
    ],
  },
];

const DEFAULT_RECENTS = ['❤️', '😂', '🔥', '😍', '👏', '🥺', '🙏', '✨', '👍', '🎉'];

export const loadRecentEmojis = (): string[] => {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return Array.from(new Set(parsed.filter((e): e is string => typeof e === 'string' && e.length > 0))).slice(0, 24);
      }
    }
  } catch {}
  return DEFAULT_RECENTS;
};

export const recordRecentEmoji = (emoji: string): string[] => {
  const prev = loadRecentEmojis().filter((e) => e !== emoji);
  const next = [emoji, ...prev].slice(0, 24);
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {}
  return next;
};

export const EmojiPickerSheet: React.FC<EmojiPickerSheetProps> = ({
  isOpen,
  onSelect,
  onClose,
  expanded = false,
  className = '',
}) => {
  const [activeCategory, setActiveCategory] = useState<string>('smileys');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [recentEmojis, setRecentEmojis] = useState<string[]>(() => loadRecentEmojis());

  const displayedEmojis = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      const all = EMOJI_CATEGORIES.flatMap((cat) => cat.items);
      const unique = new Map<string, EmojiEntry>();
      all.forEach((item) => {
        if (!unique.has(item.char)) unique.set(item.char, item);
      });
      return Array.from(unique.values())
        .filter((item) => item.char.includes(q) || item.keywords.includes(q))
        .map((item) => item.char);
    }

    if (activeCategory === 'recent') {
      return Array.from(new Set(recentEmojis));
    }

    const cat = EMOJI_CATEGORIES.find((c) => c.id === activeCategory);
    return cat ? Array.from(new Set(cat.items.map((i) => i.char))) : [];
  }, [activeCategory, searchQuery, recentEmojis]);

  if (!isOpen) return null;

  const handlePick = (emoji: string) => {
    const updated = recordRecentEmoji(emoji);
    setRecentEmojis(updated);
    onSelect(emoji);
  };

  return (
    <div
      className={`w-full rounded-2xl bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden flex flex-col ${className}`}
    >
      {/* Search + Close */}
      <div className="p-2 border-b border-neutral-100 dark:border-neutral-900 flex items-center space-x-2 shrink-0">
        <div className="flex-1 h-8 px-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-900 flex items-center space-x-1.5 text-neutral-500">
          <Search size={13} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ইমোজি খুঁজুন (love, fire, smile)..."
            className="w-full bg-transparent text-xs text-neutral-950 dark:text-white placeholder-neutral-500 focus:outline-hidden"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-neutral-400 hover:text-neutral-700 dark:hover:text-white"
            >
              <X size={12} />
            </button>
          )}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-900 hover:text-neutral-950 dark:hover:text-white"
            aria-label="Close emoji picker"
          >
            <X size={15} />
          </button>
        )}
      </div>

      {/* Category Tabs */}
      {!searchQuery && (
        <div className="px-2 py-1.5 border-b border-neutral-100 dark:border-neutral-900 flex items-center justify-between gap-1 overflow-x-auto no-scrollbar shrink-0">
          {EMOJI_CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`px-2 py-1 rounded-lg flex items-center space-x-1 text-[11px] font-bold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-neutral-950 dark:bg-white text-white dark:text-black'
                    : 'text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900'
                }`}
              >
                <Icon size={12} />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Emoji Grid */}
      <div
        className={`p-2 overflow-y-auto no-scrollbar ${
          expanded ? 'h-[48dvh] max-h-[420px]' : 'max-h-52'
        }`}
      >
        {displayedEmojis.length === 0 ? (
          <div className="py-6 text-center text-xs text-neutral-500">
            কোনো ইমোজি পাওয়া যায়নি
          </div>
        ) : (
          <div className="grid grid-cols-8 gap-1">
            {displayedEmojis.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => handlePick(emoji)}
                className="h-9 rounded-xl flex items-center justify-center text-xl hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-90 transition-transform"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
