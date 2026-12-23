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
import { collection, doc, setDoc, deleteDoc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { DEFAULT_AVATAR_URL } from '../../utils/defaultAvatars';
import { uploadMediaToTelegram, deleteTelegramMedia } from '../../utils/telegramMedia';
import { CameraCaptureModal } from '../media/CameraCaptureModal';
import { ImageEditorModal } from '../media/ImageEditorModal';
import { safeLocalStorageSet } from '../../utils/safeStorage';
import { copyToClipboardSafe } from '../../utils/clipboardUtils';
import { useBackHandler } from '../../utils/backStack';
import { sanitizeFirestoreData } from '../../utils/firestoreUtils';
import { ShopOrder } from '../../types';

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

const CATEGORIES = ['All', 'Fashion', 'Presets', 'Camera Gear', 'Electronics', 'Prints', 'Art & Crafts', 'Others'];

interface ShopScreenProps {
  onBack?: () => void;
  onOpenDirectMessage?: (username: string, sellerUid?: string) => void;
  onRequireAuth?: (message?: string) => void;
}

export const ShopScreen: React.FC<ShopScreenProps> = ({ onBack, onOpenDirectMessage, onRequireAuth }) => {
  const { currentUser } = useAuth();
  const { startUpload, updateProgress, finishUpload, resetUpload } = useUploadProgress();
  const [products, setProducts] = useState<ShopProduct[]>(() => {
    try {
      const stored = localStorage.getItem('aissymon_user_shop_products');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch (e) {
      console.error(e);
    }
    return [];
  });

  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [wishlist, setWishlist] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('aissymon_shop_wishlist');
      if (saved) {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) ? parsed : [];
      }
    } catch {}
    return [];
  });
  const [cartItems, setCartItems] = useState<ShopProduct[]>(() => {
    try {
      const saved = localStorage.getItem('aissymon_shop_cart');
      if (saved) {
        const parsed = JSON.parse(saved);
        return Array.isArray(parsed) ? parsed : [];
      }
    } catch {}
    return [];
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [isCheckoutStep, setIsCheckoutStep] = useState(false);
  const [checkoutSuccess, setCartCheckoutSuccess] = useState(false);
  const [confirmedOrderId, setConfirmedOrderId] = useState<string | null>(null);
  const [orderBuyerName, setOrderBuyerName] = useState(currentUser?.displayName || '');
  const [orderBuyerPhone, setOrderBuyerPhone] = useState('');
  const [orderAddress, setOrderAddress] = useState('');
  const [orderPaymentMethod, setOrderPaymentMethod] = useState<'bkash' | 'nagad'>('bkash');
  const [orderSenderNumber, setOrderSenderNumber] = useState('');
  const [orderTrxId, setOrderTrxId] = useState('');
  const [orderError, setOrderError] = useState('');
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);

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

  useBackHandler(
    Boolean(!showCameraModal && !editorFile && (cartOpen || selectedProduct || isAddModalOpen)),
    () => {
      if (cartOpen) { setCartOpen(false); return; }
      if (selectedProduct) { setSelectedProduct(null); return; }
      if (isAddModalOpen) { setIsAddModalOpen(false); }
    }
  );

  // Real-time Firestore sync for shop products
  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'shopProducts'), (snapshot) => {
      const firestoreProds: ShopProduct[] = [];
      snapshot.forEach(docSnap => {
        firestoreProds.push({ id: docSnap.id, ...docSnap.data() } as ShopProduct);
      });
      
      // Sort newest first
      firestoreProds.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      setProducts(firestoreProds);
      safeLocalStorageSet('aissymon_user_shop_products', JSON.stringify(firestoreProds.slice(0, 40)));
    }, (err) => {
      console.warn('Firestore shopProducts snapshot error:', err);
    });

    return () => unsub();
  }, []);

  // Persist wishlist & cart to localStorage
  useEffect(() => {
    safeLocalStorageSet('aissymon_shop_wishlist', JSON.stringify(wishlist.slice(0, 100)));
  }, [wishlist]);

  useEffect(() => {
    safeLocalStorageSet('aissymon_shop_cart', JSON.stringify(cartItems.slice(0, 50)));
  }, [cartItems]);

  useEffect(() => {
    if (currentUser?.displayName && !orderBuyerName) {
      setOrderBuyerName(currentUser.displayName);
    }
  }, [currentUser?.displayName]);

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

  const handleCopyNumber = async (number: string, label: string) => {
    const ok = await copyToClipboardSafe(number);
    if (ok) {
      setCopiedText(label);
      setTimeout(() => {
        setCopiedText(null);
      }, 2000);
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingOrder) return;
    setOrderError('');

    if (!currentUser?.uid) {
      setOrderError('অর্ডার সম্পন্ন করতে অনুগ্রহ করে লগইন করুন।');
      return;
    }
    if (cartItems.length === 0) {
      setOrderError('আপনার কার্ট খালি রয়েছে।');
      return;
    }
    if (!orderBuyerName.trim() || !orderBuyerPhone.trim() || !orderAddress.trim()) {
      setOrderError('অনুগ্রহ করে নাম, মোবাইল নম্বর এবং ডেলিভারি ঠিকানা দিন।');
      return;
    }
    if (!orderSenderNumber.trim() || !orderTrxId.trim()) {
      setOrderError('পেমেন্ট প্রেরক নম্বর এবং ট্রানজেকশন আইডি (TrxID) দিন।');
      return;
    }

    setIsSubmittingOrder(true);
    try {
      const orderId = `order_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const sellerIds: string[] = Array.from(
        new Set<string>(
          cartItems
            .map((item) => item.sellerUid)
            .filter((uid): uid is string => typeof uid === 'string' && Boolean(uid))
        )
      );
      const currency = cartItems[0]?.currency || 'BDT';
      const orderPayload: ShopOrder = {
        id: orderId,
        buyerUid: currentUser.uid,
        buyerUsername: currentUser.username,
        buyerName: orderBuyerName.trim(),
        buyerPhone: orderBuyerPhone.trim(),
        shippingAddress: orderAddress.trim(),
        paymentMethod: orderPaymentMethod,
        senderNumber: orderSenderNumber.trim(),
        trxId: orderTrxId.trim().toUpperCase(),
        totalAmount: totalPrice,
        currency,
        items: cartItems.map((item) => ({
          productId: item.id,
          title: item.title,
          price: item.price,
          currency: item.currency,
          seller: item.seller,
          sellerUid: item.sellerUid,
          imageUrl: item.imageUrl,
        })),
        sellerUid: sellerIds[0] || '',
        sellerIds,
        status: 'pending',
        createdAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'shopOrders', orderId), sanitizeFirestoreData(orderPayload));

      // Notify sellers via real Firestore notifications
      await Promise.allSettled(
        sellerIds
          .filter((sid) => sid !== currentUser.uid)
          .map((sid) => {
            const notifId = `notif_order_${orderId}_${sid}`;
            return setDoc(
              doc(db, 'notifications', notifId),
              sanitizeFirestoreData({
                id: notifId,
                recipientId: sid,
                senderId: currentUser.uid,
                senderUsername: currentUser.username,
                senderPhotoURL: currentUser.photoURL || DEFAULT_AVATAR_URL,
                senderIsVerified: !!currentUser.isVerified,
                senderHasGoldCrown: !!currentUser.hasGoldCrown,
                type: 'shop_order',
                commentText: `New shop order (${orderId.slice(-6).toUpperCase()}) • ${orderPaymentMethod.toUpperCase()} TrxID: ${orderTrxId.trim().toUpperCase()}`,
                isRead: false,
                createdAt: serverTimestamp(),
              })
            );
          })
      );

      setConfirmedOrderId(orderId);
      setIsCheckoutStep(false);
      setCartCheckoutSuccess(true);
      setCartItems([]);
      setOrderSenderNumber('');
      setOrderTrxId('');
    } catch (err: any) {
      setOrderError(err?.message || 'অর্ডার জমা দিতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setIsSubmittingOrder(false);
    }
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

    if (!currentUser?.uid) {
      setFormError('পণ্য প্রকাশ করতে অনুগ্রহ করে লগইন করুন।');
      onRequireAuth?.('শপে পণ্য বিক্রি করতে অনুগ্রহ করে লগইন করুন।');
      return;
    }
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
    startUpload('আপলোড হচ্ছে');

    try {
      const uploaded = await uploadMediaToTelegram(productFile, {
        category: 'shop_media',
        username: currentUser.username,
        caption: newTitle.trim(),
        mediaType: 'image',
        onProgress: (pct, stage) => updateProgress(Math.min(92, pct), stage),
      });

      const createdProduct: ShopProduct = {
        id: `user_prod_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        title: newTitle.trim(),
        price: Number(newPrice),
        originalPrice: newOriginalPrice ? Number(newOriginalPrice) : undefined,
        currency: newCurrency,
        description: newDescription.trim() || 'সরাসরি বিক্রেতার বিকাশ/নগদে পেমেন্ট করে অর্ডার কনফার্ম করুন।',
        seller: currentUser.username,
        sellerUid: currentUser.uid,
        sellerDisplayName: currentUser.displayName || currentUser.username,
        sellerAvatar: currentUser.photoURL || DEFAULT_AVATAR_URL,
        sellerIsVerified: currentUser.isVerified || false,
        sellerHasGoldCrown: currentUser.hasGoldCrown || false,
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

      updateProgress(96, 'সংরক্ষণ হচ্ছে...');
      await setDoc(doc(db, 'shopProducts', createdProduct.id), sanitizeFirestoreData(createdProduct));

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
      setFormError(err?.message || 'পণ্য প্রকাশ করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setIsPublishing(false);
    }
  };

  const [pendingDeleteProduct, setPendingDeleteProduct] = useState<{ id: string; title: string } | null>(null);
  const [deletingProduct, setDeletingProduct] = useState(false);

  const handleDeleteProduct = async (productId: string) => {
    setDeletingProduct(true);
    const target = products.find(p => p.id === productId);
    try {
      await deleteDoc(doc(db, 'shopProducts', productId));
    } catch (err: any) {
      console.warn('Could not delete product from Firestore:', err);
      setOrderError(err?.message || 'পণ্যটি মুছে ফেলা যায়নি।');
      setDeletingProduct(false);
      setPendingDeleteProduct(null);
      return;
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
    setDeletingProduct(false);
    setPendingDeleteProduct(null);
  };

  const totalPrice = cartItems.reduce((sum, item) => sum + item.price, 0);

  return (
    <div id="shop-screen-root" className="w-full h-full flex flex-col bg-white dark:bg-black text-neutral-900 dark:text-neutral-100 select-none overflow-hidden">
      {/* Top Shop Header */}
      <header id="shop-header" className="w-full h-12 px-3 shrink-0 flex items-center justify-between border-b border-neutral-100 dark:border-neutral-900 bg-white/95 dark:bg-black/95 backdrop-blur-md z-30">
        <div className="flex items-center space-x-1.5 min-w-0">
          {onBack && (
            <button 
              id="shop-back-btn" 
              onClick={onBack} 
              className="min-w-[40px] min-h-[40px] flex items-center justify-center -ml-1.5 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 rounded-full cursor-pointer"
              aria-label="Back"
            >
              <ArrowLeft size={20} />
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
            onClick={() => {
              if (!currentUser?.uid) {
                onRequireAuth?.('শপে পণ্য বিক্রি করতে অনুগ্রহ করে লগইন করুন।');
                return;
              }
              setIsAddModalOpen(true);
            }}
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
              onClick={() => {
                if (!currentUser?.uid) {
                  onRequireAuth?.('শপে পণ্য বিক্রি করতে অনুগ্রহ করে লগইন করুন।');
                  return;
                }
                setIsAddModalOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-amber-500 text-black font-extrabold text-xs cursor-pointer"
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
                  {product.imageUrl ? (
                    <img 
                      src={product.imageUrl} 
                      alt={product.title} 
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      loading="lazy"
                    />
                  ) : (
                    <div className="w-full h-full bg-neutral-200 dark:bg-neutral-800" />
                  )}
                  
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
                      <span className="px-1.5 py-0.5 rounded-md bg-neutral-950/90 dark:bg-white/95 text-white dark:text-black text-[9px] font-black backdrop-blur-xs">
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
              className="w-full h-[100dvh] sm:h-auto sm:max-w-[480px] sm:max-h-[90vh] bg-white dark:bg-black text-neutral-900 dark:text-neutral-100 rounded-none sm:rounded-[28px] border-0 sm:border sm:border-neutral-200 dark:sm:border-neutral-800 p-4.5 pt-safe pb-8 overflow-y-auto no-scrollbar shadow-2xl flex flex-col space-y-4"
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
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 text-neutral-400 cursor-pointer"
                  aria-label="Close"
                >
                  <X size={20} />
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
                        <Upload size={14} className="text-neutral-950 dark:text-white" />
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
              className="w-full h-[100dvh] sm:h-auto sm:max-w-[460px] sm:max-h-[90vh] bg-white dark:bg-black text-neutral-900 dark:text-neutral-100 rounded-none sm:rounded-[28px] border-0 sm:border sm:border-neutral-200 dark:sm:border-neutral-800 p-4.5 pt-safe pb-8 overflow-y-auto no-scrollbar shadow-2xl flex flex-col space-y-4"
            >
              {/* Top Modal Nav */}
              <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
                <span className="text-xs font-extrabold uppercase tracking-wider text-neutral-400">
                  {selectedProduct.category}
                </span>
                <button 
                  onClick={() => setSelectedProduct(null)}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-900 text-neutral-400 cursor-pointer"
                  aria-label="Close"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Product Big Image */}
              <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-neutral-200 dark:bg-neutral-800 shadow-xs">
                {selectedProduct.imageUrl ? (
                  <img 
                    src={selectedProduct.imageUrl} 
                    alt={selectedProduct.title} 
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-neutral-200 dark:bg-neutral-800" />
                )}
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
                      onOpenDirectMessage(selectedProduct.seller, selectedProduct.sellerUid);
                      setSelectedProduct(null);
                    }}
                    className="px-2.5 py-1 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-black hover:opacity-90 font-bold text-xs flex items-center space-x-1 cursor-pointer"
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
                    onClick={() =>
                      setPendingDeleteProduct({
                        id: selectedProduct.id,
                        title: selectedProduct.title || 'এই পণ্যটি',
                      })
                    }
                    className="p-3 rounded-xl font-bold text-xs flex items-center space-x-1.5 transition-all bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 cursor-pointer"
                    title="Delete Product"
                  >
                    <Trash2 size={16} />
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
              className="fixed bottom-0 left-0 right-0 max-w-[440px] mx-auto bg-white dark:bg-black rounded-t-3xl border-t border-neutral-200 dark:border-neutral-800 z-50 p-4 max-h-[82vh] flex flex-col shadow-2xl"
            >
              <div className="flex items-center justify-between pb-3 border-b border-neutral-100 dark:border-neutral-800">
                <div className="flex items-center space-x-2">
                  <ShoppingBag size={20} className="text-amber-500" />
                  <span className="font-bold text-sm">
                    {isCheckoutStep ? 'অর্ডার ও পেমেন্ট তথ্য' : `আপনার শপিং কার্ট (${cartItems.length})`}
                  </span>
                </div>
                <button
                  onClick={() => {
                    setIsCheckoutStep(false);
                    setCartOpen(false);
                  }}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
                  aria-label="Close Cart"
                >
                  <X size={19} />
                </button>
              </div>

              {checkoutSuccess ? (
                <div className="py-8 text-center space-y-3">
                  <div className="w-14 h-14 mx-auto rounded-full bg-emerald-500/20 text-emerald-500 flex items-center justify-center">
                    <Check size={28} />
                  </div>
                  <h4 className="font-bold text-base">অর্ডার সফলভাবে জমা হয়েছে!</h4>
                  {confirmedOrderId && (
                    <p className="text-[11px] font-mono text-amber-500 font-bold">
                      Order ID: #{confirmedOrderId.slice(-8).toUpperCase()}
                    </p>
                  )}
                  <p className="text-xs text-neutral-400">
                    আপনার অর্ডার ও TrxID বিক্রেতার কাছে পাঠানো হয়েছে। প্রোফাইলের Orders &amp; Payments থেকে স্ট্যাটাস দেখতে পারবেন।
                  </p>
                  <button
                    onClick={() => {
                      setCartCheckoutSuccess(false);
                      setConfirmedOrderId(null);
                      setIsCheckoutStep(false);
                      setCartOpen(false);
                    }}
                    className="px-4 py-2 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-black font-bold text-xs cursor-pointer"
                  >
                    শপিং চালিয়ে যান
                  </button>
                </div>
              ) : cartItems.length === 0 ? (
                <div className="py-10 text-center text-neutral-400 text-xs space-y-2">
                  <ShoppingBag size={32} className="mx-auto opacity-30" />
                  <p>আপনার কার্ট বর্তমানে খালি রয়েছে।</p>
                </div>
              ) : isCheckoutStep ? (
                <form onSubmit={handlePlaceOrder} className="flex-1 flex flex-col overflow-y-auto no-scrollbar space-y-3 pt-3">
                  {orderError && (
                    <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center space-x-2">
                      <AlertCircle size={15} className="shrink-0" />
                      <span>{orderError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-neutral-500 block mb-1">আপনার নাম *</label>
                      <input
                        type="text"
                        required
                        value={orderBuyerName}
                        onChange={(e) => setOrderBuyerName(e.target.value)}
                        placeholder="পূর্ণ নাম"
                        className="w-full px-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-xs focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-neutral-500 block mb-1">যোগাযোগ নম্বর *</label>
                      <input
                        type="tel"
                        required
                        value={orderBuyerPhone}
                        onChange={(e) => setOrderBuyerPhone(e.target.value)}
                        placeholder="01XXXXXXXXX"
                        className="w-full px-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-xs focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-neutral-500 block mb-1">ডেলিভারি / ইমেইল ঠিকানা *</label>
                    <input
                      type="text"
                      required
                      value={orderAddress}
                      onChange={(e) => setOrderAddress(e.target.value)}
                      placeholder="বাড়ি নং, রোড, এলাকা বা ডিজিটাল ডেলিভারি ইমেইল"
                      className="w-full px-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-xs focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setOrderPaymentMethod('bkash')}
                      className={`py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                        orderPaymentMethod === 'bkash'
                          ? 'border-pink-500 bg-pink-500/10 text-pink-500'
                          : 'border-neutral-200 dark:border-neutral-800 text-neutral-500'
                      }`}
                    >
                      bKash Personal
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrderPaymentMethod('nagad')}
                      className={`py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                        orderPaymentMethod === 'nagad'
                          ? 'border-amber-500 bg-amber-500/10 text-amber-500'
                          : 'border-neutral-200 dark:border-neutral-800 text-neutral-500'
                      }`}
                    >
                      Nagad Personal
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-neutral-500 block mb-1">প্রেরক নম্বর *</label>
                      <input
                        type="tel"
                        required
                        value={orderSenderNumber}
                        onChange={(e) => setOrderSenderNumber(e.target.value)}
                        placeholder="017XXXXXXXX"
                        className="w-full px-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-xs focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-neutral-500 block mb-1">TrxID *</label>
                      <input
                        type="text"
                        required
                        value={orderTrxId}
                        onChange={(e) => setOrderTrxId(e.target.value)}
                        placeholder="9J4K8L2M"
                        className="w-full px-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-xs font-mono uppercase focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={() => setIsCheckoutStep(false)}
                      className="px-4 py-3 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-xs font-bold cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmittingOrder}
                      className="flex-1 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-black font-black text-xs flex items-center justify-center space-x-2 disabled:opacity-50 cursor-pointer"
                    >
                      {isSubmittingOrder ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
                      <span>{isSubmittingOrder ? 'জমা হচ্ছে...' : `অর্ডার নিশ্চিত করুন (৳${totalPrice})`}</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex-1 flex flex-col overflow-hidden pt-2">
                  <div className="flex-1 overflow-y-auto no-scrollbar space-y-2 py-2">
                    {cartItems.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between p-2 rounded-xl bg-neutral-100 dark:bg-neutral-900">
                        <div className="flex items-center space-x-2">
                          {item.imageUrl ? (
                            <img src={item.imageUrl} alt={item.title} className="w-10 h-10 rounded-lg object-cover" />
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-neutral-200 dark:bg-neutral-800 shrink-0" />
                          )}
                          <div className="flex flex-col max-w-[200px]">
                            <span className="text-xs font-bold truncate">{item.title}</span>
                            <span className="text-[10px] text-neutral-400">
                              {item.currency === 'BDT' ? `৳${item.price}` : `$${item.price}`} • @{item.seller}
                            </span>
                          </div>
                        </div>
                        <button
                          onClick={() => setCartItems(prev => prev.filter((_, i) => i !== idx))}
                          className="text-neutral-400 hover:text-rose-500 p-1 cursor-pointer"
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
                      onClick={() => {
                        setOrderError('');
                        setIsCheckoutStep(true);
                      }}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-black font-black text-xs flex items-center justify-center space-x-2 shadow-lg cursor-pointer"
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
      <ConfirmDialog
        isOpen={Boolean(pendingDeleteProduct)}
        title="পণ্যটি ডিলিট করতে চান?"
        description={`"${pendingDeleteProduct?.title || ''}" শপ থেকে স্থায়ীভাবে মুছে যাবে।`}
        confirmText="হ্যাঁ, ডিলিট করুন"
        cancelText="বাতিল"
        loading={deletingProduct}
        onConfirm={() => {
          if (pendingDeleteProduct) return handleDeleteProduct(pendingDeleteProduct.id);
        }}
        onCancel={() => setPendingDeleteProduct(null)}
      />
    </div>
  );
};
