import React, { useEffect, useState } from 'react';
import {
  CreditCard,
  Eye,
  EyeOff,
  Power,
  Save,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { useAdmin } from '../../context/AdminContext';
import { BoostPaymentMethodKey, BoostPaymentSettings } from '../../types';
import { BOOST_PAYMENT_METHODS, mergeBoostPaymentSettings } from '../../utils/boostPricing';

export const AdminBoostPaymentSettingsScreen: React.FC = () => {
  const { boostPaymentSettings, updateBoostPaymentSettings } = useAdmin();
  const [form, setForm] = useState<BoostPaymentSettings>(() =>
    mergeBoostPaymentSettings(boostPaymentSettings)
  );
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setForm(mergeBoostPaymentSettings(boostPaymentSettings));
  }, [boostPaymentSettings]);

  const updateMethod = (
    key: BoostPaymentMethodKey,
    patch: Partial<BoostPaymentSettings['methods'][BoostPaymentMethodKey]>
  ) => {
    setForm((prev) => ({
      ...prev,
      methods: {
        ...prev.methods,
        [key]: {
          ...prev.methods[key],
          ...patch,
        },
      },
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    setErrorMsg(null);

    for (const meta of BOOST_PAYMENT_METHODS) {
      const cfg = form.methods[meta.key];
      if (cfg.enabled && !cfg.number.trim()) {
        setErrorMsg(`${meta.label} সক্রিয় করতে একটি বৈধ পেমেন্ট নম্বর লিখুন।`);
        return;
      }
    }

    setSaving(true);
    try {
      await updateBoostPaymentSettings(form);
      setSavedMsg('Boost পেমেন্ট সেটিংস সফলভাবে সেভ হয়েছে এবং কাস্টমার চেকআউটে সাথে সাথে সিঙ্ক হয়েছে।');
      setTimeout(() => setSavedMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'সেটিংস সেভ করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setSaving(false);
    }
  };

  const activeCustomerMethodsCount = BOOST_PAYMENT_METHODS.filter((m) => {
    const cfg = form.methods[m.key];
    return cfg.enabled && cfg.visible && cfg.number.trim().length > 0;
  }).length;

  return (
    <div className="w-full flex-1 p-3.5 md:p-5 space-y-4 overflow-y-auto no-scrollbar pb-28 text-neutral-900 dark:text-neutral-100">
      {/* Header Banner */}
      <div className="p-4 rounded-2xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3">
        <div className="flex items-center space-x-3 min-w-0">
          <div className="p-2.5 rounded-xl bg-amber-500 text-black shrink-0">
            <CreditCard size={18} />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold truncate">Boost Payment Settings</h2>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              bKash, Nagad এবং Rocket স্বাধীনভাবে নিয়ন্ত্রণ করুন • কাস্টমার দেখবে: {activeCustomerMethodsCount}/3
            </p>
          </div>
        </div>
        <div className="hidden sm:flex items-center space-x-1.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
          <ShieldCheck size={14} />
          <span>Backend Synced</span>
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

      <form onSubmit={handleSave} className="space-y-3.5">
        {BOOST_PAYMENT_METHODS.map((meta) => {
          const cfg = form.methods[meta.key];
          const isLiveToCustomer = cfg.enabled && cfg.visible && cfg.number.trim().length > 0;
          return (
            <div
              key={meta.key}
              className={`p-4 rounded-2xl bg-white dark:bg-neutral-900 border ${meta.borderClass} space-y-3`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-neutral-100 dark:border-neutral-800">
                <div className="flex items-center space-x-2">
                  <span className={`px-2.5 py-1 rounded-lg text-xs font-extrabold ${meta.badgeClass}`}>
                    {meta.labelBn}
                  </span>
                  <span
                    className={`text-[10px] font-bold ${
                      isLiveToCustomer
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-neutral-400'
                    }`}
                  >
                    {isLiveToCustomer ? '● কাস্টমারের কাছে দৃশ্যমান' : '○ লুকানো / বন্ধ'}
                  </span>
                </div>

                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => updateMethod(meta.key, { enabled: !cfg.enabled })}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center space-x-1 transition-colors cursor-pointer ${
                      cfg.enabled
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                        : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-500 border border-neutral-200 dark:border-neutral-700'
                    }`}
                  >
                    <Power size={12} />
                    <span>{cfg.enabled ? 'Enabled' : 'Disabled'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => updateMethod(meta.key, { visible: !cfg.visible })}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center space-x-1 transition-colors cursor-pointer ${
                      cfg.visible
                        ? 'bg-neutral-950 dark:bg-white text-white dark:text-black'
                        : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-500 border border-neutral-200 dark:border-neutral-700'
                    }`}
                  >
                    {cfg.visible ? <Eye size={12} /> : <EyeOff size={12} />}
                    <span>{cfg.visible ? 'Visible' : 'Hidden'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400 block">
                    {meta.label} পেমেন্ট নম্বর
                  </label>
                  <input
                    type="text"
                    value={cfg.number}
                    onChange={(e) => updateMethod(meta.key, { number: e.target.value })}
                    placeholder={`Enter ${meta.label} number`}
                    className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 text-sm font-mono focus:outline-hidden focus:border-amber-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400 block">
                    অ্যাকাউন্ট ধরন
                  </label>
                  <select
                    value={cfg.accountType}
                    onChange={(e) =>
                      updateMethod(meta.key, {
                        accountType: e.target.value as 'Personal' | 'Agent' | 'Merchant',
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 text-sm focus:outline-hidden focus:border-amber-500"
                  >
                    <option value="Personal">Personal</option>
                    <option value="Agent">Agent</option>
                    <option value="Merchant">Merchant</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400 block">
                  {meta.label} পেমেন্ট নির্দেশনা
                </label>
                <input
                  type="text"
                  value={cfg.instructions}
                  onChange={(e) => updateMethod(meta.key, { instructions: e.target.value })}
                  placeholder="Customer payment instructions..."
                  className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 text-xs focus:outline-hidden focus:border-amber-500"
                />
              </div>
            </div>
          );
        })}

        {/* General Instructions */}
        <div className="p-4 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-2">
          <label className="text-xs font-bold block">সাধারণ পেমেন্ট নির্দেশনা</label>
          <textarea
            rows={2}
            value={form.generalInstructions}
            onChange={(e) => setForm((prev) => ({ ...prev, generalInstructions: e.target.value }))}
            className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 text-xs focus:outline-hidden focus:border-amber-500 resize-none"
          />
          {boostPaymentSettings.updatedBy && (
            <p className="text-[10px] text-neutral-400">
              সর্বশেষ আপডেট করেছেন: @{boostPaymentSettings.updatedBy}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold flex items-center justify-center space-x-2 active:scale-[0.99] transition-all disabled:opacity-60 cursor-pointer"
        >
          {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
          <span>{saving ? 'সেভ হচ্ছে...' : 'Boost পেমেন্ট সেটিংস সেভ করুন'}</span>
        </button>
      </form>
    </div>
  );
};
