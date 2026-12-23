import React, { useEffect, useState } from 'react';
import {
  Tag,
  Plus,
  Trash2,
  Save,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Power,
  Percent,
  Minus,
  RotateCcw,
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import {
  BoostPricingSettings,
  BoostServicePackage,
  BoostServiceType,
} from '../../types';
import {
  BOOST_SERVICES_META,
  buildStandardPackages,
  calculatePackagePrice,
  formatMoney,
  mergeBoostPricingSettings,
  roundMoney,
} from '../../utils/boostPricing';
import { ConfirmDialog } from '../common/ConfirmDialog';

export const AdminBoostPricingScreen: React.FC = () => {
  const { boostPricingSettings, updateBoostPricingSettings } = useAdmin();
  const [form, setForm] = useState<BoostPricingSettings>(() =>
    mergeBoostPricingSettings(boostPricingSettings)
  );
  const [multiplierInput, setMultiplierInput] = useState<string>(() =>
    String(mergeBoostPricingSettings(boostPricingSettings).discountMultiplier)
  );
  const [activeService, setActiveService] = useState<BoostServiceType>('likes');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingDeletePkg, setPendingDeletePkg] = useState<{ id: string; label: string; quantity: number } | null>(null);

  useEffect(() => {
    const merged = mergeBoostPricingSettings(boostPricingSettings);
    setForm(merged);
    setMultiplierInput(String(merged.discountMultiplier));
  }, [boostPricingSettings]);

  const serviceCfg = form.services[activeService];
  const discountPercent = Math.round(form.discountMultiplier * 100);

  const updateService = (
    key: BoostServiceType,
    patch: Partial<BoostPricingSettings['services'][BoostServiceType]>
  ) => {
    setForm((prev) => ({
      ...prev,
      services: {
        ...prev.services,
        [key]: {
          ...prev.services[key],
          ...patch,
        },
      },
    }));
  };

  const updatePackage = (pkgId: string, patch: Partial<BoostServicePackage>) => {
    updateService(activeService, {
      packages: serviceCfg.packages.map((p) => (p.id === pkgId ? { ...p, ...patch } : p)),
    });
  };

  const addPackage = () => {
    const newPkg: BoostServicePackage = {
      id: `${activeService}_${Date.now()}`,
      label: 'Custom Tier',
      description: '',
      quantity: 100,
      referencePrice: roundMoney(serviceCfg.referencePricePerUnit * 100),
      enabled: true,
    };
    updateService(activeService, {
      packages: [...serviceCfg.packages, newPkg],
    });
  };

  const deletePackage = (pkgId: string) => {
    updateService(activeService, {
      packages: serviceCfg.packages.filter((p) => p.id !== pkgId),
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    setErrorMsg(null);

    const parsedMult = Number(multiplierInput);
    if (!Number.isFinite(parsedMult) || parsedMult <= 0 || parsedMult > 2) {
      setErrorMsg('ডিসকাউন্ট মাল্টিপ্লায়ার ০.০১ থেকে ২.০০ এর মধ্যে হতে হবে (যেমন ০.৫০ = ৫০%)।');
      return;
    }

    setSaving(true);
    try {
      await updateBoostPricingSettings({ ...form, discountMultiplier: parsedMult });
      setSavedMsg('Boost প্রাইসিং ও প্যাকেজ সফলভাবে সেভ হয়েছে। নতুন অর্ডারে সাথে সাথে কার্যকর হবে।');
      setTimeout(() => setSavedMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'প্রাইসিং সেভ করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full flex-1 p-3.5 md:p-5 space-y-4 overflow-y-auto no-scrollbar pb-28 text-neutral-900 dark:text-neutral-100">
      {/* Header Banner */}
      <div className="p-4 rounded-2xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3">
        <div className="flex items-center space-x-3 min-w-0">
          <div className="p-2.5 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-black shrink-0">
            <Tag size={18} />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold truncate">Boost Pricing Management</h2>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Likes, Comments, Followers, Saves ও Reposts-এর দাম সহজেই বাড়ান বা কমান
            </p>
          </div>
        </div>
      </div>

      {savedMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center space-x-2">
          <CheckCircle2 size={15} className="shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center space-x-2">
          <AlertCircle size={15} className="shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-4">
        {/* Global Pricing Rules */}
        <div className="p-4 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-3">
          <div className="flex items-center space-x-2 text-xs font-extrabold">
            <Percent size={14} className="text-neutral-700 dark:text-neutral-300" />
            <span>গ্লোবাল প্রাইসিং ও নীতিমালা</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400 block">
                কারেন্সি
              </label>
              <select
                value={form.currency}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    currency: e.target.value === 'USD' ? 'USD' : 'BDT',
                  }))
                }
                className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 text-xs font-bold focus:outline-hidden focus:border-neutral-900 dark:focus:border-white"
              >
                <option value="BDT">BDT (৳)</option>
                <option value="USD">USD ($)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400 block">
                TikTok রেফারেন্স মাল্টিপ্লায়ার (যেমন 0.50 = 50%)
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max="2"
                value={multiplierInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setMultiplierInput(val);
                  const num = Number(val);
                  if (val !== '' && Number.isFinite(num) && num > 0 && num <= 2) {
                    setForm((prev) => ({ ...prev, discountMultiplier: num }));
                  }
                }}
                className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 text-xs font-mono font-bold focus:outline-hidden focus:border-neutral-900 dark:focus:border-white"
              />
            </div>

            <div className="space-y-1 flex flex-col justify-end">
              <label className="flex items-center space-x-2 text-xs font-semibold cursor-pointer p-2 rounded-xl bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800">
                <input
                  type="checkbox"
                  checked={form.allowMultipleServicesPerOrder}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      allowMultipleServicesPerOrder: e.target.checked,
                    }))
                  }
                  className="accent-neutral-900 dark:accent-white"
                />
                <span>এক অর্ডারে একাধিক সার্ভিস</span>
              </label>
            </div>
          </div>

          <label className="flex items-center space-x-2 text-[11px] text-neutral-600 dark:text-neutral-300 cursor-pointer">
            <input
              type="checkbox"
              checked={form.allowPromotionOnOtherUsersPosts}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  allowPromotionOnOtherUsersPosts: e.target.checked,
                }))
              }
              className="accent-neutral-900 dark:accent-white"
            />
            <span>অন্য ইউজারের পোস্ট প্রমোট করার অনুমতি (বন্ধ রাখলে শুধুমাত্র নিজের পোস্ট বুস্ট করা যাবে)</span>
          </label>
          <p className="text-[10px] text-neutral-500">
            নোট: কোনো TikTok মূল্য স্বয়ংক্রিয়ভাবে অনুমান করা হয়নি। নিচে আপনার যাচাইকৃত (Verified) TikTok রেফারেন্স মূল্য বসান; কাস্টমার মূল্য ফর্মুলা অনুযায়ী অটো-ক্যালকুলেট হবে।
          </p>
        </div>

        {/* Service Tabs (5 Services including Comments) */}
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 bg-neutral-100 dark:bg-neutral-900 p-1 rounded-2xl border border-neutral-200 dark:border-neutral-800">
          {BOOST_SERVICES_META.map((meta) => {
            const cfg = form.services[meta.key];
            const isActive = activeService === meta.key;
            return (
              <button
                key={meta.key}
                type="button"
                onClick={() => setActiveService(meta.key)}
                className={`py-2 px-2 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center justify-center space-x-1 ${
                  isActive
                    ? 'bg-neutral-950 dark:bg-white text-white dark:text-black'
                    : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200/70 dark:hover:bg-neutral-800'
                }`}
              >
                <span className="truncate">{meta.label}</span>
                {!cfg.enabled && <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />}
              </button>
            );
          })}
        </div>

        {/* Active Service Editor */}
        <div className="p-4 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-100 dark:border-neutral-800">
            <div>
              <h3 className="text-sm font-extrabold">{serviceCfg.label} সার্ভিস সেটিংস</h3>
              <p className="text-[11px] text-neutral-500">
                প্রতি ইউনিট রেফারেন্স মূল্য ও প্যাকেজ কাস্টমাইজ করুন
              </p>
            </div>
            <button
              type="button"
              onClick={() => updateService(activeService, { enabled: !serviceCfg.enabled })}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 cursor-pointer ${
                serviceCfg.enabled
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                  : 'bg-rose-500/15 text-rose-500 border border-rose-500/30'
              }`}
            >
              <Power size={13} />
              <span>{serviceCfg.enabled ? 'Service Enabled' : 'Service Disabled'}</span>
            </button>
          </div>

          {/* Quick Customer Rate per 1,000 (+/- easy adjust) */}
          <div className="p-3 rounded-xl bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs font-extrabold block">
                  {serviceCfg.label} কাস্টমার দাম (প্রতি ১,০০০)
                </span>
                <span className="text-[10.5px] text-neutral-500">
                  এখানে দাম বাড়ালে/কমালে ইউজার যত খুশি কাস্টম পরিমাণ দিলে নিচে অটোমেটিক সেই দামে টাকা হিসাব হবে
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const currentPer1k = serviceCfg.referencePricePerUnit * 1000 * form.discountMultiplier;
                    const nextPer1k = Math.max(0, roundMoney(currentPer1k - 10));
                    const nextRefUnit = form.discountMultiplier > 0 ? nextPer1k / 1000 / form.discountMultiplier : 0;
                    updateService(activeService, {
                      referencePricePerUnit: Math.max(0, Number(nextRefUnit.toFixed(6))),
                    });
                  }}
                  className="w-8 h-8 rounded-lg bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 flex items-center justify-center cursor-pointer"
                  aria-label="Decrease price"
                  title="৳10 কমান"
                >
                  <Minus size={14} />
                </button>
                <input
                  type="number"
                  step="1"
                  min="0"
                  value={roundMoney(serviceCfg.referencePricePerUnit * 1000 * form.discountMultiplier)}
                  onChange={(e) => {
                    const nextPer1k = Math.max(0, Number(e.target.value) || 0);
                    const nextRefUnit = form.discountMultiplier > 0 ? nextPer1k / 1000 / form.discountMultiplier : 0;
                    updateService(activeService, {
                      referencePricePerUnit: Math.max(0, Number(nextRefUnit.toFixed(6))),
                    });
                  }}
                  className="w-24 h-8 px-2.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-xs font-mono font-bold text-center"
                />
                <button
                  type="button"
                  onClick={() => {
                    const currentPer1k = serviceCfg.referencePricePerUnit * 1000 * form.discountMultiplier;
                    const nextPer1k = roundMoney(currentPer1k + 10);
                    const nextRefUnit = form.discountMultiplier > 0 ? nextPer1k / 1000 / form.discountMultiplier : 0;
                    updateService(activeService, {
                      referencePricePerUnit: Math.max(0, Number(nextRefUnit.toFixed(6))),
                    });
                  }}
                  className="w-8 h-8 rounded-lg bg-neutral-950 dark:bg-white text-white dark:text-black flex items-center justify-center cursor-pointer"
                  aria-label="Increase price"
                  title="৳10 বাড়ান"
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>
            <p className="text-[10.5px] text-neutral-500">
              বর্তমান রেট: <strong>{formatMoney(serviceCfg.referencePricePerUnit * 1000 * form.discountMultiplier, form.currency)}</strong> প্রতি ১,০০০ •{' '}
              <strong>{formatMoney(serviceCfg.referencePricePerUnit * form.discountMultiplier, form.currency)}</strong> প্রতি ১ ইউনিট
            </p>
          </div>

          {/* Unit Reference Price */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400 block">
                Reference মূল্য (প্রতি ১ ইউনিট, {form.currency})
              </label>
              <input
                type="number"
                step="0.0001"
                min="0"
                value={serviceCfg.referencePricePerUnit}
                onChange={(e) =>
                  updateService(activeService, {
                    referencePricePerUnit: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                placeholder="e.g. 0.40"
                className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 text-xs font-mono font-bold focus:outline-hidden focus:border-neutral-900 dark:focus:border-white"
              />
            </div>

            <div className="flex flex-col justify-end">
              <label className="flex items-center space-x-2 text-xs font-semibold cursor-pointer p-2.5 rounded-xl bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800">
                <input
                  type="checkbox"
                  checked={serviceCfg.customEnabled}
                  onChange={(e) => updateService(activeService, { customEnabled: e.target.checked })}
                  className="accent-neutral-950 dark:accent-white"
                />
                <span>আনলিমিটেড কাস্টম পরিমাণ চালু রাখুন</span>
              </label>
            </div>
          </div>

          {/* Predefined Packages List */}
          <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold">
                প্যাকেজ সমূহ ({serviceCfg.packages.length})
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    updateService(activeService, {
                      packages: buildStandardPackages(activeService, serviceCfg.referencePricePerUnit),
                    })
                  }
                  className="px-2.5 py-1.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 text-[11px] font-bold flex items-center space-x-1 cursor-pointer"
                >
                  <RotateCcw size={12} />
                  <span>4টি স্ট্যান্ডার্ড (100 / 5K / 10K / 50K)</span>
                </button>
                <button
                  type="button"
                  onClick={addPackage}
                  className="px-2.5 py-1.5 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-black text-[11px] font-bold flex items-center space-x-1 cursor-pointer"
                >
                  <Plus size={13} />
                  <span>যোগ করুন</span>
                </button>
              </div>
            </div>

            {serviceCfg.packages.length === 0 ? (
              <p className="text-xs text-neutral-400 text-center py-4">
                কোনো প্যাকেজ যোগ করা হয়নি।
              </p>
            ) : (
              <div className="space-y-2">
                {serviceCfg.packages.map((pkg) => {
                  const calc = calculatePackagePrice(
                    pkg.referencePrice,
                    form.discountMultiplier,
                    pkg.fixedPrice,
                    serviceCfg.referencePricePerUnit,
                    pkg.quantity
                  );
                  return (
                    <div
                      key={pkg.id}
                      className="p-3 rounded-xl bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 space-y-2"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-neutral-400 block">
                            প্যাকেজ নাম (যেমন: Starter, Standard, Premium)
                          </label>
                          <input
                            type="text"
                            maxLength={40}
                            value={pkg.label || ''}
                            onChange={(e) => updatePackage(pkg.id, { label: e.target.value })}
                            placeholder="Package name"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-semibold"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-neutral-400 block">
                            বিবরণ (Description)
                          </label>
                          <input
                            type="text"
                            maxLength={120}
                            value={pkg.description || ''}
                            onChange={(e) => updatePackage(pkg.id, { description: e.target.value })}
                            placeholder="Short description for customers"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-12 gap-2 items-end">
                        <div className="col-span-4 sm:col-span-3 space-y-1">
                          <label className="text-[10px] font-bold text-neutral-400 block">পরিমাণ</label>
                          <input
                            type="number"
                            min="1"
                            value={pkg.quantity}
                            onChange={(e) =>
                              updatePackage(pkg.id, {
                                quantity: Math.max(1, Math.floor(Number(e.target.value) || 1)),
                              })
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-mono font-bold"
                          />
                        </div>

                        <div className="col-span-4 sm:col-span-3 space-y-1">
                          <label className="text-[10px] font-bold text-neutral-400 block">
                            Ref Price ({form.currency})
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={pkg.referencePrice}
                            onChange={(e) =>
                              updatePackage(pkg.id, {
                                referencePrice: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            placeholder="Auto"
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-mono"
                          />
                        </div>

                        <div className="col-span-4 sm:col-span-3 space-y-1">
                          <label className="text-[10px] font-bold text-neutral-400 block">
                            কাস্টমার প্রাইস
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={pkg.fixedPrice ?? ''}
                            onChange={(e) => {
                              const raw = e.target.value;
                              updatePackage(pkg.id, {
                                fixedPrice: raw === '' ? undefined : Math.max(0, Number(raw) || 0),
                              });
                            }}
                            placeholder={`Auto: ${calc.customerTotal}`}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-mono text-neutral-900 dark:text-white font-bold"
                          />
                        </div>

                        <div className="col-span-12 sm:col-span-3 flex items-center justify-between sm:justify-end space-x-2 pt-1 sm:pt-0">
                          <span className="text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400 sm:hidden">
                            {formatMoney(calc.customerTotal, form.currency)}
                          </span>
                          <div className="flex items-center space-x-1.5">
                            <button
                              type="button"
                              onClick={() => updatePackage(pkg.id, { enabled: !pkg.enabled })}
                              className={`px-2 py-1.5 rounded-lg text-[10px] font-bold cursor-pointer ${
                                pkg.enabled
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-500'
                              }`}
                            >
                              {pkg.enabled ? 'চালু' : 'বন্ধ'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingDeletePkg({
                                  id: pkg.id,
                                  label: pkg.label || `${pkg.quantity}`,
                                  quantity: pkg.quantity,
                                })
                              }
                              className="p-1.5 rounded-lg bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 cursor-pointer"
                              aria-label="Delete package"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-3 rounded-2xl bg-neutral-950 hover:bg-neutral-800 dark:bg-white dark:hover:bg-neutral-200 text-white dark:text-black text-xs font-extrabold flex items-center justify-center space-x-2 active:scale-[0.99] transition-all disabled:opacity-60 cursor-pointer"
        >
          {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
          <span>{saving ? 'সেভ হচ্ছে...' : 'Boost প্রাইসিং ও প্যাকেজ সেভ করুন'}</span>
        </button>
      </form>
      <ConfirmDialog
        isOpen={Boolean(pendingDeletePkg)}
        title="এই প্যাকেজটি ডিলিট করতে চান?"
        description={`${pendingDeletePkg?.label || ''} (${(pendingDeletePkg?.quantity || 0).toLocaleString()}) প্যাকেজটি তালিকা থেকে মুছে যাবে। পরিবর্তন স্থায়ী করতে পরে Save চাপুন।`}
        confirmText="হ্যাঁ, ডিলিট করুন"
        cancelText="বাতিল"
        loading={false}
        onConfirm={() => {
          if (pendingDeletePkg) deletePackage(pendingDeletePkg.id);
          setPendingDeletePkg(null);
        }}
        onCancel={() => setPendingDeletePkg(null)}
      />
    </div>
  );
};
