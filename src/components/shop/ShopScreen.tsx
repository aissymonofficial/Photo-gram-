import React, { useState, useEffect, useRef } from 'react';
import { 
  ShoppingBag, 
  Search, 
  Heart, 
  Plus, 
  Sparkles, 
  Check, 
  ChevronRight, 
  Tag, 
  ArrowLeft,
  X,
  CreditCard,
  Phone,
  Copy,
  CheckCircle2,
  Trash2,
  Image as ImageIcon,
  ExternalLink,
  MessageCircle,
  AlertCircle,
  Share2,
  Camera,
  Crop,
  Loader2,
  Upload
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { useUploadProgress } from '../../context/UploadProgressContext';
import { Avatar } from '../common/Avatar';
import { VerifiedBadge } from '../common/VerifiedBadge';
import { GoldCrownBadge } from '../common/GoldCrownBadge';
import { db } from '../../firebase/config';
import { collection, doc, setDoc, deleteDoc, onSnapshot } from 'firebase/firestore';
import { uploadMediaToTelegram, deleteTelegramMedia } from '../../utils/telegramMedia';
import { CameraCaptureModal } from '../media/CameraCaptureModal';
import { ImageEditorModal } from '../media/ImageEditorModal';

export interface ShopProduct {
  id: string;
  title: string;
  price: number;
  originalPrice?: number;
  currency: 'BDT' | 'USD';
  description?: string;
  seller: string;
  sellerUid?: string;
  sellerDisplayName?: string;
  sellerAvatar: string;
  sellerIsVerified?: boolean;
  sellerHasGoldCrown?: boolean;
  imageUrl: string;
  telegramFileId?: string;
  telegramMessageId?: number;
  telegramChatId?: string;
  uniqueMediaId?: string;
  category: string;
  inStock: boolean;
  rating: number;
  bkashNumber?: string;
  nagadNumber?: string;
  contactNumber?: string;
  createdAt: string;
  isUserListing?: boolean;
}

const DEFAULT_PRODUCTS: ShopProduct[] = [
  {
    id: 'prod_seed_001',
    title: 'Social City VIP Gold Crown Oversized Hoodie (Black Edition)',
    price: 1850,
    originalPrice: 2400,
    currency: 'BDT',
    description: 'প্রিমিয়াম ভারী কটন কাপড়ের আরামদায়ক হুডি। গোল্ডেন ক্রাউন এমব্রয়ডারি করা বিশেষ এডিশন। ফ্রি হোম ডেলিভারি।',
    seller: 'aissymon_official',
    sellerDisplayName: 'Social City Official',
    sellerAvatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80',
    sellerIsVerified: true,
    sellerHasGoldCrown: true,
    imageUrl: 'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?auto=format&fit=crop&w=600&q=80',
    category: 'Fashion',
    inStock: true,
    rating: 4.9,
    bkashNumber: '01700000000',
    nagadNumber: '01800000000',
    contactNumber: '+8801700000000',
    createdAt: new Date().toISOString(),
    isUserListing: false
  },
  {
    id: 'prod_seed_002',
    title: 'Cinematic Moody Lightroom Presets Pack (15 DNG + XMP)',
    price: 499,
    originalPrice: 1200,
    currency: 'BDT',
    description: 'মোবাইল ও পিসির জন্য লাইটরুমের বেস্ট সিনেমাটিক কালার গ্রেডিং প্রিসেট। ১-ক্লিকে ইনস্টাগ্রাম রেডি ছবি তৈরি করুন।',
    seller: 'official_creator',
    sellerDisplayName: 'Official Studio',
    sellerAvatar: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?auto=format&fit=crop&w=150&q=80',
    sellerIsVerified: true,
    sellerHasGoldCrown: true,
    imageUrl: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=600&q=80',
    category: 'Presets',
    inStock: true,
    rating: 5.0,
    bkashNumber: '01912345678',
    nagadNumber: '01712345678',
    createdAt: new Date().toISOString(),
    isUserListing: false
  },
  {
    id: 'prod_seed_003',
    title: 'Handcrafted Genuine Leather Camera Neck Strap',
    price: 1250,
    originalPrice: 1600,
    currency: 'BDT',
    description: 'আসল চামড়ার টেকসই ও আরামদায়ক ক্যামেরা বেল্ট। ডিএসএলআর ও মিররলেস ক্যামেরার সাথে ব্যবহারযোগ্য।',
    seller: 'wander_lens',
    sellerDisplayName: 'Wander Lens Studio',
    sellerAvatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&q=80',
    sellerIsVerified: false,
    sellerHasGoldCrown: false,
    imageUrl: 'https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?auto=format&fit=crop&w=600&q=80',
    category: 'Camera Gear',
    inStock: true,
    rating: 4.8,
    bkashNumber: '01898765432',
    nagadNumber: '01698765432',
    createdAt: new Date().toISOString(),
    isUserListing: false
  },
  {
    id: 'prod_seed_004',
    title: 'Aurora Night Sky Limited Fine Art Canvas Print (24x36)',
    price: 3200,
    originalPrice: 4500,
    currency: 'BDT',
    description: 'উচ্চমানের ফ্রেম সহ ক্যানভাস প্রিন্ট। ড্রয়িং রুম বা স্টুডিও সাজানোর জন্য অনবদ্য পেইন্টিং।',
    seller: 'aurora_art',
    sellerDisplayName: 'Aurora Gallery',
    sellerAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80',
    sellerIsVerified: true,
    sellerHasGoldCrown: false,
    imageUrl: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=600&q=80',
    category: 'Prints',
    inStock: true,
    rating: 4.9,
    bkashNumber: '01711223344',
    nagadNumber: '01511223344',
    createdAt: new Date().toISOString(),
    isUserListing: false
  }
];

const CATEGORIES = ['All', 'Fashion', 'Presets', 'Camera Gear', 'Electronics', 'Prints', 'Art & Crafts', 'Others'];

interface ShopScreenProps {
  onBack?: () => void;
  onOpenDirectMessage?: (username: string) => void;
}

export const ShopScreen: React.FC<ShopScreenProps> = ({ onBack, onOpenDirectMessage }) => {
  const { currentUser } = useAuth();
  const { startUpload, updateProgress, finishUpload, resetUpload } = useUploadProgress();
  const [products, setProducts] = useState<ShopProduct[]>(() => {
    try {
      const stored = localStorage.getItem('aissymon_user_shop_products');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (e) {
      console.error(e);
    }
    return DEFAULT_PRODUCTS;
  });

  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [cartItems, setCartItems] = useState<ShopProduct[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutSuccess, setCartCheckoutSuccess] = useState(false);

  // Modal states
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<ShopProduct | null>(null);
  const [copiedText, setCopiedText] = useState<string | null>(null);

  // Add Product Form State
  const [newTitle, setNewTitle] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newOriginalPrice, setNewOriginalPrice] = useState('');
  const [newCurrency, setNewCurrency] = useState<'BDT' | 'USD'>('BDT');
  const [newCategory, setNewCategory] = useState('Fashion');
  const [productFile, setProductFile] = useState<File | null>(null);
  const [productPreviewUrl, setProductPreviewUrl] = useState('');
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [editorFile, setEditorFile] = useState<File | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);
  const productFileInputRef = useRef<HTMLInputElement>(null);

  const [newDescription, setNewDescription] = useState('');
  const [newBkash, setNewBkash] = useState('');
  const [newNagad, setNewNagad] = useState('');
  const [newContact, setNewContact] = useState('');
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState(false);

  useEffect(() => {
    return () => {
      if (productPreviewUrl) URL.revokeObjectURL(productPreviewUrl);
    };
  }, [productPreviewUrl]);

  // Real-time Firestore sync for shop products
  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'shopProducts'), (snapshot) => {
      const firestoreProds: ShopProduct[] = [];
      snapshot.forEach(docSnap => {
        firestoreProds.push({ id: docSnap.id, ...docSnap.data() } as ShopProduct);
      });
      
      // Sort newest first
      firestoreProds.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      
      // Combine firestore user products with default preset products if not already included
      const combined = [...firestoreProds];
      DEFAULT_PRODUCTS.forEach(dp => {
        if (!combined.some(p => p.id === dp.id)) {
          combined.push(dp);
        }
      });
      setProducts(combined);
    }, (err) => {
      console.warn('Firestore shopProducts snapshot error (offline fallback):', err);
    });

    return () => unsub();
  }, []);

  // Sync to local storage as offline cache
  useEffect(() => {
    try {
      localStorage.setItem('aissymon_user_shop_products', JSON.stringify(products));
    } catch (e) {
      console.error(e);
    }
  }, [products]);

  const filteredProducts = products.filter(p => {
    const matchesCat = selectedCategory === 'All' || p.category === selectedCategory;
    const q = searchQuery.toLowerCase();
    const matchesSearch = 
      (p.title || '').toLowerCase().includes(q) || 
      (p.seller || '').toLowerCase().includes(q) ||
      (p.description && p.description.toLowerCase().includes(q));
    return matchesCat && matchesSearch;
  });

  const toggleWishlist = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setWishlist(prev => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const addToCart = (product: ShopProduct, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setCartItems(prev => [...prev, product]);
  };

  const handleCopyNumber = (number: string, label: string) => {
    navigator.clipboard.writeText(number);
    setCopiedText(label);
    setTimeout(() => {
      setCopiedText(null);
    }, 2000);
  };

  const handleSelectProductFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('অনুগ্রহ করে একটি সঠিক ছবি (Image) নির্বাচন করুন');
      return;
    }
    setEditorFile(file);
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPublishing) return;
    setFormError('');

    if (!newTitle.trim()) {
      setFormError('পণ্যের নাম প্রদান করুন (Title is required)');
      return;
    }
    if (!newPrice || isNaN(Number(newPrice)) || Number(newPrice) <= 0) {
      setFormError('সঠিক মূল্য প্রদান করুন (Valid price required)');
      return;
    }
    if (!productFile) {
      setFormError('গ্যালারি বা ক্যামেরা থেকে পণ্যের একটি ছবি যোগ করুন');
      return;
    }
    if (!newBkash.trim() && !newNagad.trim()) {
      setFormError('কমপক্ষে একটি বিকাশ বা নগদ পার্সোনাল নম্বর প্রদান করুন');
      return;
    }

    setIsPublishing(true);
    startUpload('শপের পণ্যের ছবি আপলোড হচ্ছে...');

    try {
      const uploaded = await uploadMediaToTelegram(productFile, {
        category: 'shop_media',
        username: currentUser?.username,
        caption: newTitle.trim(),
        mediaType: 'image',
        onProgress: (pct, stage) => updateProgress(pct, stage),
      });

      const createdProduct: ShopProduct = {
        id: `user_prod_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        title: newTitle.trim(),
        price: Number(newPrice),
        originalPrice: newOriginalPrice ? Number(newOriginalPrice) : undefined,
        currency: newCurrency,
        description: newDescription.trim() || 'উচ্চমানের অরিজিনাল পণ্য। সরাসরি বিক্রেতার বিকাশ/নগদে পেমেন্ট করে অর্ডার কনফার্ম করুন।',
        seller: currentUser?.username || 'user_seller',
        sellerUid: currentUser?.uid,
        sellerDisplayName: currentUser?.displayName || currentUser?.username || 'Seller',
        sellerAvatar: currentUser?.photoURL || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80',
        sellerIsVerified: currentUser?.isVerified || false,
        sellerHasGoldCrown: currentUser?.hasGoldCrown || false,
        imageUrl: uploaded.url,
        telegramFileId: uploaded.telegramFileId,
        telegramMessageId: uploaded.telegramMessageId,
        telegramChatId: uploaded.telegramChatId,
        uniqueMediaId: uploaded.uniqueMediaId,
        category: newCategory,
        inStock: true,
        rating: 5.0,
        bkashNumber: newBkash.trim(),
        nagadNumber: newNagad.trim(),
        contactNumber: newContact.trim(),
        createdAt: new Date().toISOString(),
        isUserListing: true,
      };

      if (currentUser?.uid) {
        await setDoc(doc(db, 'shopProducts', createdProduct.id), createdProduct).catch((err) => {
          console.warn('Could not write product to Firestore:', err);
        });
      }

      finishUpload('✓ পণ্যের ছবি ও তথ্য প্রকাশিত হয়েছে!');
      setProducts(prev => [createdProduct, ...prev.filter(p => p.id !== createdProduct.id)]);
      setFormSuccess(true);

      setTimeout(() => {
        setFormSuccess(false);
        setIsAddModalOpen(false);
        setNewTitle('');
        setNewPrice('');
        setNewOriginalPrice('');
        if (productPreviewUrl) URL.revokeObjectURL(productPreviewUrl);
        setProductFile(null);
        setProductPreviewUrl('');
        setNewDescription('');
        setNewBkash('');
        setNewNagad('');
        setNewContact('');
      }, 1200);
    } catch (err: any) {
      resetUpload();
      setFormError(err?.message || 'ছবি আপলোড করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setIsPublishing(false);
    }
  };

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleDeleteProduct = async (productId: string) => {
    if (confirmDeleteId !== productId) {
      setConfirmDeleteId(productId);
      setTimeout(() => setConfirmDeleteId(null), 4000);
      return;
    }
    setConfirmDeleteId(null);
    const target = products.find(p => p.id === productId);
    try {
      await deleteDoc(doc(db, 'shopProducts', productId));
    } catch (err) {
      console.warn('Could not delete product from Firestore:', err);
    }
    if (target?.telegramMessageId || target?.uniqueMediaId) {
      deleteTelegramMedia({
        telegramMessageId: target.telegramMessageId,
        uniqueMediaId: target.uniqueMediaId,
        telegramChatId: target.telegramChatId,
      }).catch(() => {});
    }
    setProducts(prev => prev.filter(p => p.id !== productId));
    setSelectedProduct(null);
  };

  const totalPrice = cartItems.reduce((sum, item) => sum + item.price, 0);

  return (
    <div id="shop-screen-root" className="w-full h-full flex flex-col bg-neutral-50 dark:bg-black text-neutral-900 dark:text-neutral-100 select-none overflow-hidden">
      {/* Top Shop Header */}
      <header id="shop-header" className="w-full h-11 px-3 shrink-0 flex items-center justify-between border-b border-neutral-100 dark:border-neutral-900 bg-white/95 dark:bg-black/95 backdrop-blur-md z-30">
        <div className="flex items-center space-x-1.5 min-w-0">
          {onBack && (
            <button 
              id="shop-back-btn" 
              onClick={onBack} 
              className="p-1 -ml-1 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-full"
            >
              <ArrowLeft size={18} />
            </button>
          )}
          <div className="flex flex-col min-w-0">
            <span className="font-extrabold text-xs tracking-tight flex items-center space-x-1">
              <span className="truncate">Creator Shop</span>
              <span className="px-1 py-0.2 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[8px] font-black border border-emerald-500/20 shrink-0">
                bKash • Nagad
              </span>
            </span>
            <span className="text-[9px] text-neutral-400 truncate">পণ্য বিক্রি ও কিনতে পারবেন</span>
          </div>
        </div>

        {/* Header Action Buttons */}
        <div className="flex items-center space-x-1.5 shrink-0">
          {/* + Sell Product Button */}
          <button
            id="open-sell-product-modal-btn"
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center space-x-1 px-2.5 py-1 rounded-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-black font-extrabold text-[10px] shadow-2xs active:scale-95 transition-all cursor-pointer"
          >
            <Plus size={13} className="stroke-[3]" />
            <span>+ বিক্রি করুন</span>
          </button>

          {/* Cart Button */}
          <button 
            id="shop-cart-btn"
            onClick={() => setCartOpen(true)}
            className="relative p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 active:scale-95 transition-transform cursor-pointer"
            aria-label="Shopping Cart"
          >
            <ShoppingBag size={18} />
            {cartItems.length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-0.5 rounded-full bg-rose-500 text-white text-[8px] font-black flex items-center justify-center border border-white dark:border-black">
                {cartItems.length}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Search & Category Pills */}
      <div className="px-3 pt-2 pb-1 space-y-2 shrink-0 bg-white dark:bg-black border-b border-neutral-100 dark:border-neutral-900">
        {/* Search Bar */}
        <div className="flex items-center space-x-2 bg-neutral-100 dark:bg-neutral-900 px-3 py-1.5 rounded-xl text-xs">
          <Search size={16} className="text-neutral-400" />
          <input 
            id="shop-search-input"
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="পণ্য, প্রিসেট, হুডি বা বিক্রেতা সার্চ করুন..."
            className="bg-transparent flex-1 focus:outline-none placeholder-neutral-400 dark:placeholder-neutral-500"
          />
          {searchQuery && (
            <button onClick={() => setSearchQuery('')} className="text-neutral-400">
              <X size={14} />
            </button>
          )}
        </div>

        {/* Category Filter Pills */}
        <div className="flex items-center space-x-1.5 overflow-x-auto no-scrollbar py-1">
          {CATEGORIES.map(cat => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
                selectedCategory === cat
                  ? 'bg-neutral-900 text-white dark:bg-white dark:text-black shadow-xs'
                  : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Product Feed Grid */}
      <div id="shop-products-grid" className="flex-1 overflow-y-auto no-scrollbar p-3 grid grid-cols-2 gap-3 pb-24">
        {filteredProducts.length === 0 ? (
          <div className="col-span-2 py-16 flex flex-col items-center justify-center text-center space-y-3 text-neutral-400">
            <ShoppingBag size={40} className="stroke-[1.5] opacity-40" />
            <div className="space-y-1">
              <h4 className="font-bold text-sm text-neutral-600 dark:text-neutral-300">কোনো পণ্য পাওয়া যায়নি</h4>
              <p className="text-xs">আপনি চাইলে প্রথম পণ্যটি আপলোড করতে পারেন!</p>
            </div>
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="px-4 py-2 rounded-xl bg-amber-500 text-black font-extrabold text-xs"
            >
              + নতুন পণ্য আপলোড করুন
            </button>
          </div>
        ) : (
          filteredProducts.map(product => {
            const isWish = wishlist.includes(product.id);
            const isMyProduct = currentUser && (currentUser.uid === product.sellerUid || currentUser.username === product.seller);

            return (
              <motion.div
                key={product.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                onClick={() => setSelectedProduct(product)}
                className="bg-white dark:bg-neutral-900 border border-neutral-100 dark:border-neutral-800/80 rounded-2xl overflow-hidden flex flex-col shadow-xs cursor-pointer hover:border-neutral-300 dark:hover:border-neutral-700 transition-all group"
              >
                {/* Product Thumbnail */}
                <div className="relative w-full aspect-square bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                  <img 
                    src={product.imageUrl} 
                    alt={product.title} 
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />
                  
                  {/* Wishlist Button */}
                  <button
                    onClick={(e) => toggleWishlist(product.id, e)}
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-black/40 backdrop-blur-md text-white hover:scale-110 active:scale-95 transition-transform"
                    aria-label="Wishlist"
                  >
                    <Heart size={15} className={isWish ? 'fill-rose-500 text-rose-500' : 'text-white'} />
                  </button>

                  {/* Badge: User Listing or Sale */}
                  <div className="absolute bottom-2 left-2 flex flex-col space-y-1">
                    {product.isUserListing && (
                      <span className="px-1.5 py-0.5 rounded-md bg-sky-500/90 text-white text-[9px] font-black backdrop-blur-xs">
                        User Listing
                      </span>
                    )}
                    {product.originalPrice && (
                      <span className="px-1.5 py-0.5 rounded-md bg-rose-600 text-white text-[9px] font-black backdrop-blur-xs">
                        SALE
                      </span>
                    )}
                  </div>
                </div>

                {/* Product Meta */}
                <div className="p-2.5 flex-1 flex flex-col justify-between space-y-2">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-1 text-[10px] text-neutral-400 font-bold">
                      <span className="truncate">@{product.seller}</span>
                      {product.sellerIsVerified && <VerifiedBadge size={11} />}
                      {product.sellerHasGoldCrown && <GoldCrownBadge size={11} />}
                    </div>

                    <h3 className="text-xs font-bold leading-tight line-clamp-2 text-neutral-900 dark:text-neutral-100">
                      {product.title}
                    </h3>
                  </div>

                  <div className="pt-1 flex items-center justify-between">
                    <div>
                      <span className="font-extrabold text-sm text-neutral-900 dark:text-white">
                        {product.currency === 'BDT' ? `৳${product.price}` : `$${product.price}`}
                      </span>
                      {product.originalPrice && (
                        <span className="ml-1 text-[10px] text-neutral-400 line-through">
                          {product.currency === 'BDT' ? `৳${product.originalPrice}` : `$${product.originalPrice}`}
                        </span>
                      )}
                    </div>

                    <button
                      onClick={(e) => addToCart(product, e)}
                      className="p-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-600 dark:text-amber-400 font-bold text-xs active:scale-95 transition-all"
                      title="Add to Cart"
                    >
                      <ShoppingBag size={14} />
                    </button>
                  </div>
                </div>
              </motion.div>
            );
          })
        )}
      </div>

      {/* ========================================================================= */}
      {/* 1. ADD / SELL PRODUCT MODAL (For Any User) */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {isAddModalOpen && (
          <div 
            id="add-product-modal-backdrop"
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-xs p-0 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: '100%' }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: '100%' }}
              transition={{ type: 'spring', damping: 26, stiffness: 320 }}
              className="w-full max-w-[480px] bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-t-[32px] sm:rounded-[28px] border border-neutral-200 dark:border-neutral-800 p-4.5 pb-8 max-h-[90vh] overflow-y-auto no-scrollbar shadow-2xl flex flex-col space-y-4"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between pb-3 border-b border-neutral-100 dark:border-neutral-800">
                <div className="flex items-center space-x-2">
                  <div className="p-2 rounded-xl bg-amber-500/20 text-amber-500">
                    <ShoppingBag size={20} className="stroke-[2.5]" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm">নতুন পণ্য আপলোড ও বিক্রি করুন</h3>
                    <p className="text-[10px] text-neutral-400">নিজের বিকাশ/নগদ নম্বর দিয়ে সরাসরি অর্ডার নিন</p>
                  </div>
                </div>
                <button 
                  onClick={() => setIsAddModalOpen(false)}
                  className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-400"
                >
                  <X size={18} />
                </button>
              </div>

              {formSuccess ? (
                <div className="py-10 text-center space-y-3">
                  <div className="w-14 h-14 mx-auto rounded-full bg-emerald-500/20 text-emerald-500 flex items-center justify-center animate-bounce">
                    <CheckCircle2 size={32} />
                  </div>
                  <h4 className="font-bold text-base">পণ্যটি সফলভাবে শপে আপলোড হয়েছে!</h4>
                  <p className="text-xs text-neutral-400">
                    এখন যে কোনো গ্রাহক আপনার প্রোডাক্ট দেখে সরাসরি বিকাশ/নগদে পেমেন্ট পাঠাতে পারবে।
                  </p>
                </div>
              ) : (
                <form onSubmit={handleAddProduct} className="space-y-3.5">
                  {formError && (
                    <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs flex items-center space-x-2">
                      <AlertCircle size={16} className="shrink-0" />
                      <span>{formError}</span>
                    </div>
                  )}

                  {/* 1. Title */}
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-neutral-600 dark:text-neutral-300">
                      পণ্যের নাম (Product Title) *
                    </label>
                    <input 
                      type="text"
                      value={newTitle}
                      onChange={e => setNewTitle(e.target.value)}
                      placeholder="যেমন: প্রিমিয়াম ব্ল্যাক টি-শার্ট / লাইটরুম প্রিসেট"
                      className="w-full px-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs focus:outline-none focus:border-amber-500"
                      required
                    />
                  </div>

                  {/* 2. Price & Currency */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-neutral-600 dark:text-neutral-300">
                        বিক্রয় মূল্য (Price) *
                      </label>
                      <div className="relative flex items-center">
                        <span className="absolute left-3 text-xs font-bold text-neutral-400">
                          {newCurrency === 'BDT' ? '৳' : '$'}
                        </span>
                        <input 
                          type="number"
                          value={newPrice}
                          onChange={e => setNewPrice(e.target.value)}
                          placeholder="500"
                          className="w-full pl-7 pr-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs focus:outline-none focus:border-amber-500"
                          required
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-neutral-600 dark:text-neutral-300">
                        কারেন্সি (Currency)
                      </label>
                      <select 
                        value={newCurrency}
                        onChange={e => setNewCurrency(e.target.value as 'BDT' | 'USD')}
                        className="w-full px-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs focus:outline-none focus:border-amber-500"
                      >
                        <option value="BDT">৳ BDT (টাকা)</option>
                        <option value="USD">$ USD (ডলার)</option>
                      </select>
                    </div>
                  </div>

                  {/* 3. Category */}
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-neutral-600 dark:text-neutral-300">
                      ক্যাটাগরি (Category)
                    </label>
                    <select 
                      value={newCategory}
                      onChange={e => setNewCategory(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs focus:outline-none focus:border-amber-500"
                    >
                      {CATEGORIES.filter(c => c !== 'All').map(c => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>

                  {/* 4. Product Image Upload (Gallery & Camera) */}
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-neutral-600 dark:text-neutral-300">
                      পণ্যের ছবি (Gallery / Camera) *
                    </label>

                    <input
                      ref={productFileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleSelectProductFile}
                      className="hidden"
                    />

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => productFileInputRef.current?.click()}
                        className="py-2.5 px-3 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 border border-neutral-200 dark:border-neutral-700 text-xs font-bold flex items-center justify-center space-x-1.5 cursor-pointer"
                      >
                        <Upload size={14} className="text-sky-500" />
                        <span>গ্যালারি থেকে নিন</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowCameraModal(true)}
                        className="py-2.5 px-3 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 border border-neutral-200 dark:border-neutral-700 text-xs font-bold flex items-center justify-center space-x-1.5 cursor-pointer"
                      >
                        <Camera size={14} className="text-amber-500" />
                        <span>ক্যামেরা দিয়ে তুলুন</span>
                      </button>
                    </div>

                    {productPreviewUrl && (
                      <div className="mt-2 w-full h-36 rounded-xl overflow-hidden border border-neutral-200 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800 relative">
                        <img src={productPreviewUrl} alt="Product Preview" className="w-full h-full object-cover" />
                        <div className="absolute top-2 right-2 flex items-center space-x-1.5">
                          {productFile && (
                            <button
                              type="button"
                              onClick={() => setEditorFile(productFile)}
                              className="p-1.5 rounded-full bg-black/65 text-white hover:bg-black/85 cursor-pointer"
                              title="ক্রপ ও এডিট"
                            >
                              <Crop size={13} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              URL.revokeObjectURL(productPreviewUrl);
                              setProductFile(null);
                              setProductPreviewUrl('');
                            }}
                            className="p-1.5 rounded-full bg-rose-600/85 text-white hover:bg-rose-700 cursor-pointer"
                            title="ছবি সরান"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                        <span className="absolute bottom-1.5 left-2 px-1.5 py-0.5 rounded-md bg-black/60 text-white text-[9px] font-bold">
                          Product Preview
                        </span>
                      </div>
                    )}
                  </div>

                  {/* 5. Payment Details (bKash & Nagad) */}
                  <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2.5">
                    <span className="text-xs font-black text-amber-700 dark:text-amber-300 block flex items-center space-x-1">
                      <CreditCard size={14} />
                      <span>আপনার পেমেন্ট রিসিভ করার মাধ্যম (Payment Numbers)</span>
                    </span>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-neutral-700 dark:text-neutral-300">
                          বিকাশ পার্সোনাল নম্বর *
                        </label>
                        <input 
                          type="tel"
                          value={newBkash}
                          onChange={e => setNewBkash(e.target.value)}
                          placeholder="017XXXXXXXX"
                          className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-xs focus:outline-none focus:border-amber-500"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-neutral-700 dark:text-neutral-300">
                          নগদ পার্সোনাল নম্বর
                        </label>
                        <input 
                          type="tel"
                          value={newNagad}
                          onChange={e => setNewNagad(e.target.value)}
                          placeholder="018XXXXXXXX"
                          className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-xs focus:outline-none focus:border-amber-500"
                        />
                      </div>
                    </div>
                  </div>

                  {/* 6. Description */}
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-neutral-600 dark:text-neutral-300">
                      পণ্যের বিস্তারিত বিবরণ (Description)
                    </label>
                    <textarea 
                      value={newDescription}
                      onChange={e => setNewDescription(e.target.value)}
                      placeholder="পণ্যের সাইজ, গুণগত মান ও ডেলিভারি সংক্রান্ত নিয়মাবলী লিখুন..."
                      rows={2}
                      className="w-full px-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  {/* Submit Button */}
                  <button
                    type="submit"
                    disabled={isPublishing}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-black font-black text-xs shadow-md active:scale-95 transition-all flex items-center justify-center space-x-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    {isPublishing ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        <span>আপলোড হচ্ছে...</span>
                      </>
                    ) : (
                      <>
                        <Plus size={16} className="stroke-[3]" />
                        <span>পণ্যটি শপে আপলোড করুন (Publish Product)</span>
                      </>
                    )}
                  </button>
                </form>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* 2. PRODUCT DETAIL VIEW & DIRECT PAYMENT MODAL */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {selectedProduct && (
          <div 
            id="product-detail-modal-backdrop"
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-xs p-0 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: '100%' }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: '100%' }}
              transition={{ type: 'spring', damping: 26, stiffness: 320 }}
              className="w-full max-w-[460px] bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 rounded-t-[32px] sm:rounded-[28px] border border-neutral-200 dark:border-neutral-800 p-4.5 pb-8 max-h-[90vh] overflow-y-auto no-scrollbar shadow-2xl flex flex-col space-y-4"
            >
              {/* Top Modal Nav */}
              <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
                <span className="text-xs font-extrabold uppercase tracking-wider text-neutral-400">
                  {selectedProduct.category}
                </span>
                <button 
                  onClick={() => setSelectedProduct(null)}
                  className="p-1.5 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-400"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Product Big Image */}
              <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-neutral-200 dark:bg-neutral-800 shadow-xs">
                <img 
                  src={selectedProduct.imageUrl} 
                  alt={selectedProduct.title} 
                  className="w-full h-full object-cover"
                />
                <button
                  onClick={(e) => toggleWishlist(selectedProduct.id, e)}
                  className="absolute top-2.5 right-2.5 p-2 rounded-full bg-black/50 backdrop-blur-md text-white hover:scale-110 active:scale-95 transition-transform"
                >
                  <Heart size={17} className={wishlist.includes(selectedProduct.id) ? 'fill-rose-500 text-rose-500' : 'text-white'} />
                </button>
              </div>

              {/* Title & Price */}
              <div className="space-y-1">
                <h2 className="text-base font-extrabold leading-snug">
                  {selectedProduct.title}
                </h2>
                <div className="flex items-center space-x-2">
                  <span className="text-xl font-black text-amber-500">
                    {selectedProduct.currency === 'BDT' ? `৳${selectedProduct.price}` : `$${selectedProduct.price}`}
                  </span>
                  {selectedProduct.originalPrice && (
                    <span className="text-xs text-neutral-400 line-through">
                      {selectedProduct.currency === 'BDT' ? `৳${selectedProduct.originalPrice}` : `$${selectedProduct.originalPrice}`}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                    In Stock
                  </span>
                </div>
              </div>

              {/* Seller Profile Card */}
              <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/70 border border-neutral-200/60 dark:border-neutral-700/60 flex items-center justify-between">
                <div className="flex items-center space-x-2.5">
                  <Avatar 
                    src={selectedProduct.sellerAvatar} 
                    alt={selectedProduct.seller}
                    size="sm"
                    hasGoldCrown={selectedProduct.sellerHasGoldCrown}
                  />
                  <div className="flex flex-col">
                    <div className="flex items-center space-x-1">
                      <span className="text-xs font-bold truncate max-w-[140px]">
                        @{selectedProduct.seller}
                      </span>
                      {selectedProduct.sellerIsVerified && <VerifiedBadge size={13} />}
                      {selectedProduct.sellerHasGoldCrown && <GoldCrownBadge size={13} />}
                    </div>
                    <span className="text-[10px] text-neutral-400">Verified Marketplace Seller</span>
                  </div>
                </div>

                {onOpenDirectMessage && (
                  <button
                    onClick={() => {
                      onOpenDirectMessage(selectedProduct.seller);
                      setSelectedProduct(null);
                    }}
                    className="px-2.5 py-1 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 hover:bg-sky-500/20 font-bold text-xs flex items-center space-x-1"
                  >
                    <MessageCircle size={13} />
                    <span>Chat</span>
                  </button>
                )}
              </div>

              {/* Description */}
              <div className="space-y-1">
                <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block">
                  পণ্যের বিবরণ ও ডেলিভারি
                </span>
                <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed bg-neutral-50 dark:bg-neutral-800/40 p-3 rounded-xl border border-neutral-100 dark:border-neutral-800">
                  {selectedProduct.description || 'সরাসরি বিক্রেতার সাথে যোগাযোগ করে বা বিকাশ/নগদ পেমেন্ট পাঠিয়ে অর্ডার কনফার্ম করুন।'}
                </p>
              </div>

              {/* DIRECT BKASH / NAGAD PAYMENT BOX */}
              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-amber-500/15 via-pink-500/10 to-amber-500/15 border border-amber-500/30 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-amber-700 dark:text-amber-300 flex items-center space-x-1.5">
                    <CreditCard size={15} />
                    <span>সরাসরি পেমেন্ট ও বিকাশ/নগদ তথ্য</span>
                  </span>
                  <span className="text-[10px] text-neutral-400">Personal Send Money</span>
                </div>

                {/* bKash Info */}
                {selectedProduct.bkashNumber && (
                  <div className="p-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <div className="w-6 h-6 rounded-md bg-pink-600 text-white font-black text-[10px] flex items-center justify-center">
                        bK
                      </div>
                      <div className="flex flex-col">
                        <span className="text-[10px] text-neutral-400 font-bold">বিকাশ (Personal)</span>
                        <span className="text-xs font-black tracking-wider text-pink-600 dark:text-pink-400">
                          {selectedProduct.bkashNumber}
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={() => handleCopyNumber(selectedProduct.bkashNumber!, 'bkash')}
                      className="px-2 py-1 rounded-lg bg-pink-500/10 hover:bg-pink-500/20 text-pink-600 dark:text-pink-400 text-xs font-bold flex items-center space-x-1"
                    >
                      {copiedText === 'bkash' ? (
                        <>
                          <CheckCircle2 size={13} />
                          <span>কপি হয়েছে!</span>
                        </>
                      ) : (
                        <>
                          <Copy size={13} />
                          <span>কপি নম্বর</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {/* Nagad Info */}
                {selectedProduct.nagadNumber && (
                  <div className="p-2.5 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <div className="w-6 h-6 rounded-md bg-amber-600 text-white font-black text-[10px] flex items-center justify-center">
                        Ng
                      </div>
                      <div className="flex flex-col">
                        <span className="text-[10px] text-neutral-400 font-bold">নগদ (Personal)</span>
                        <span className="text-xs font-black tracking-wider text-amber-600 dark:text-amber-400">
                          {selectedProduct.nagadNumber}
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={() => handleCopyNumber(selectedProduct.nagadNumber!, 'nagad')}
                      className="px-2 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 text-xs font-bold flex items-center space-x-1"
                    >
                      {copiedText === 'nagad' ? (
                        <>
                          <CheckCircle2 size={13} />
                          <span>কপি হয়েছে!</span>
                        </>
                      ) : (
                        <>
                          <Copy size={13} />
                          <span>কপি নম্বর</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                <p className="text-[10px] text-neutral-500 dark:text-neutral-400 italic">
                  💡 বিক্রেতার নম্বরে 'Send Money' করে ইনবক্সে ট্রানজেকশন আইডি পাঠিয়ে অর্ডার নিশ্চিত করুন।
                </p>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex items-center space-x-2">
                <button
                  onClick={() => {
                    addToCart(selectedProduct);
                    setSelectedProduct(null);
                    setCartOpen(true);
                  }}
                  className="flex-1 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-black font-black text-xs shadow-md active:scale-95 transition-all flex items-center justify-center space-x-1.5"
                >
                  <ShoppingBag size={15} />
                  <span>কার্টে যুক্ত করুন (Add to Cart)</span>
                </button>

                {/* If own product, allow delete */}
                {currentUser && (currentUser.uid === selectedProduct.sellerUid || currentUser.username === selectedProduct.seller) && (
                  <button
                    onClick={() => handleDeleteProduct(selectedProduct.id)}
                    className={`p-3 rounded-xl font-bold text-xs flex items-center space-x-1.5 transition-all ${
                      confirmDeleteId === selectedProduct.id
                        ? 'bg-rose-600 text-white shadow-md animate-pulse'
                        : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400'
                    }`}
                    title={confirmDeleteId === selectedProduct.id ? 'মুছে ফেলতে পুনরায় ট্যাপ করুন' : 'Delete Product'}
                  >
                    <Trash2 size={16} />
                    {confirmDeleteId === selectedProduct.id && (
                      <span className="text-[10px]">নিশ্চিত?</span>
                    )}
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* 3. CART DRAWER MODAL */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {cartOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setCartOpen(false)}
              className="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs"
            />

            <motion.div
              id="shop-cart-drawer"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="fixed bottom-0 left-0 right-0 max-w-[440px] mx-auto bg-white dark:bg-neutral-900 rounded-t-3xl border-t border-neutral-200 dark:border-neutral-800 z-50 p-4 max-h-[82vh] flex flex-col shadow-2xl"
            >
              <div className="flex items-center justify-between pb-3 border-b border-neutral-100 dark:border-neutral-800">
                <div className="flex items-center space-x-2">
                  <ShoppingBag size={20} className="text-amber-500" />
                  <span className="font-bold text-sm">আপনার শপিং কার্ট ({cartItems.length})</span>
                </div>
                <button onClick={() => setCartOpen(false)} className="p-1 text-neutral-400">
                  <X size={18} />
                </button>
              </div>

              {checkoutSuccess ? (
                <div className="py-8 text-center space-y-3">
                  <div className="w-14 h-14 mx-auto rounded-full bg-emerald-500/20 text-emerald-500 flex items-center justify-center">
                    <Check size={28} />
                  </div>
                  <h4 className="font-bold text-base">অর্ডার সফলভাবে প্রক্রিয়াধীন রয়েছে!</h4>
                  <p className="text-xs text-neutral-400">
                    বিক্রেতার সাথে যোগাযোগ এবং ডিজিটাল পণ্য আপনার মেসেজে পাঠিয়ে দেওয়া হচ্ছে।
                  </p>
                  <button
                    onClick={() => {
                      setCartCheckoutSuccess(false);
                      setCartItems([]);
                      setCartOpen(false);
                    }}
                    className="px-4 py-2 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-black font-bold text-xs"
                  >
                    শপিং চালিয়ে যান
                  </button>
                </div>
              ) : cartItems.length === 0 ? (
                <div className="py-10 text-center text-neutral-400 text-xs space-y-2">
                  <ShoppingBag size={32} className="mx-auto opacity-30" />
                  <p>আপনার কার্ট বর্তমানে খালি রয়েছে।</p>
                </div>
              ) : (
                <div className="flex-1 flex flex-col overflow-hidden pt-2">
                  <div className="flex-1 overflow-y-auto no-scrollbar space-y-2 py-2">
                    {cartItems.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between p-2 rounded-xl bg-neutral-100 dark:bg-neutral-800">
                        <div className="flex items-center space-x-2">
                          <img src={item.imageUrl} alt={item.title} className="w-10 h-10 rounded-lg object-cover" />
                          <div className="flex flex-col max-w-[200px]">
                            <span className="text-xs font-bold truncate">{item.title}</span>
                            <span className="text-[10px] text-neutral-400">
                              {item.currency === 'BDT' ? `৳${item.price}` : `$${item.price}`} • @{item.seller}
                            </span>
                          </div>
                        </div>
                        <button
                          onClick={() => setCartItems(prev => prev.filter((_, i) => i !== idx))}
                          className="text-neutral-400 hover:text-rose-500 p-1"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-3">
                    <div className="flex items-center justify-between text-sm font-bold">
                      <span>মোট মূল্য (Total)</span>
                      <span className="text-amber-500 font-extrabold text-base">৳{totalPrice}</span>
                    </div>

                    <button
                      onClick={() => setCartCheckoutSuccess(true)}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-black font-black text-xs flex items-center justify-center space-x-2 shadow-lg"
                    >
                      <CreditCard size={16} />
                      <span>বিকাশ / নগদ দিয়ে অর্ডার কনফার্ম করুন (৳{totalPrice})</span>
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <CameraCaptureModal
        isOpen={showCameraModal}
        onClose={() => setShowCameraModal(false)}
        mode="photo"
        onCapture={(res) => {
          setShowCameraModal(false);
          setEditorFile(res.file);
        }}
        onFallbackGallery={(files) => {
          const f = files?.[0];
          if (f) {
            setShowCameraModal(false);
            setEditorFile(f);
          }
        }}
      />

      <ImageEditorModal
        isOpen={!!editorFile}
        file={editorFile}
        defaultAspectRatio="1:1"
        onClose={() => setEditorFile(null)}
        onApply={(edited) => {
          if (productPreviewUrl) URL.revokeObjectURL(productPreviewUrl);
          setProductFile(edited.file);
          setProductPreviewUrl(edited.previewUrl);
          setEditorFile(null);
        }}
      />
    </div>
  );
};
