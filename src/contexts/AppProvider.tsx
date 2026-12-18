import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { storage } from '../utils/localStorage';
import type { Investment, Goal, Transaction, MoneyRecord, Dividend, DividendStatus, ReinvestOptions } from '../types';
import {
  DEFAULT_INVESTMENTS,
  DEFAULT_GOALS,
  DEFAULT_DIVIDENDS
} from '../data/demoData';

import { fetchMarketPrices } from '../services/marketDataService';
import type { MarketPriceData } from '../services/marketDataService';
import { isIndianMarketOpen, calculateHoldingMetrics } from '../services/portfolioCalculationService';
import {
  loadFridayTrackData,
  saveFridayTrackData,
  migrateLocalStorageToSupabase
} from '../services/fridaytrackDataService';
import { discoverDividendsForHoldings } from '../services/dividendService';
import { resolveCompanyLogo, saveCompanyLogo } from '../services/companyLogoService';
import { computeUpdatedInitialTransactionAmount, isDigitalGoldOrSilverType } from '../utils/commodityForm';
import { formatYMDDate, normalizeYMDString } from '../components/calendar-9';
import type { ProfileData as UserProfile } from '../components/ui/edit-profile';
import { AppContext } from './AppContext';
import type { ToastData, OwnerFilterType, DataTypeFilterType } from './AppContext';

const migrateMoneyRecords = (records: any[]): MoneyRecord[] => {
  if (!records || !Array.isArray(records)) return [];
  return records.map(r => {
    if (r && r.type === undefined) {
      return {
        id: r.id,
        type: 'receive',
        personName: r.personName || '',
        amount: r.amountGiven !== undefined ? r.amountGiven : (r.amount || 0),
        amountPaid: r.amountReceived !== undefined ? r.amountReceived : (r.amountPaid || 0),
        date: r.dateGiven || r.date || new Date().toISOString().split('T')[0],
        dueDate: r.expectedReturnDate || r.dueDate,
        note: r.note || '',
        isDemo: !!r.isDemo,
        createdAt: r.createdAt || new Date().toISOString(),
        updatedAt: r.updatedAt || new Date().toISOString()
      };
    }
    return r;
  });
};

const generateId = () => Math.random().toString(36).substring(2, 15);

const DEFAULT_PROFILE: UserProfile = {
  fullName: 'Investor Profile',
  email: 'investor@fridaytrack.app',
  currency: 'INR',
  investorTier: 'Free Tier',
  avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=256&auto=format&fit=crop',
  lastUpdated: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [userProfile, setUserProfileState] = useState<UserProfile>(() => {
    return storage.get<UserProfile>('user_profile_pref', DEFAULT_PROFILE);
  });

  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);

  const openEditProfile = () => setIsEditProfileOpen(true);
  const closeEditProfile = () => setIsEditProfileOpen(false);

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    return storage.get<'dark' | 'light'>('theme_pref', 'dark');
  });

  const [currency, setCurrencyState] = useState<'INR' | 'USD' | 'EUR'>(() => {
    return storage.get<'INR' | 'USD' | 'EUR'>('currency_pref', 'INR');
  });

  const [monthlyTarget, setMonthlyTargetState] = useState<number>(() => {
    return storage.get<number>('monthly_target_pref', 0);
  });

  const [investments, setInvestments] = useState<Investment[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [moneyRecords, setMoneyRecords] = useState<MoneyRecord[]>([]);
  const [dividends, setDividends] = useState<Dividend[]>(() => {
    return storage.get<Dividend[]>('fridaytrack_dividends', []);
  });

  useEffect(() => {
    storage.set('fridaytrack_dividends', dividends);
  }, [dividends]);

  const [isCloudDataLoading, setIsCloudDataLoading] = useState(true);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  const migrateLocalData = async (): Promise<boolean> => {
    if (isSyncing) return false;
    setIsSyncing(true);
    try {
      showToast('Syncing local data with cloud...', 'info');
      const result = await migrateLocalStorageToSupabase();
      if (result.success) {
        showToast('Sync complete! Local data is now secured in the cloud.', 'success');
        const updatedCloud = await loadFridayTrackData();
        if (updatedCloud) {
          setInvestments(updatedCloud.investments);
          setTransactions(updatedCloud.transactions);
          setGoals(updatedCloud.goals);
          setMoneyRecords(updatedCloud.money_records);
          if (updatedCloud.dividends) {
            setDividends(updatedCloud.dividends);
          }
          if (updatedCloud.updated_at) {
            setLastSyncedAt(updatedCloud.updated_at);
          }
        }
        return true;
      } else {
        showToast(`Sync failed: ${result.message}`, 'warning');
        return false;
      }
    } catch (err: any) {
      console.error(err);
      showToast(err.message || 'An error occurred during local data sync.', 'warning');
      return false;
    } finally {
      setIsSyncing(false);
    }
  };

  const [toast, setToast] = useState<ToastData | null>(null);
  const [ownerFilter, setOwnerFilter] = useState<OwnerFilterType>('Me');
  const [dataTypeFilter, setDataTypeFilter] = useState<DataTypeFilterType>('Real');

  const [marketPrices, setMarketPrices] = useState<Record<string, MarketPriceData>>(() => {
    const rawCache = storage.get<Record<string, MarketPriceData>>('market_price_cache', {});
    const normalized: Record<string, MarketPriceData> = {};
    Object.entries(rawCache).forEach(([key, val]) => {
      normalized[key.toUpperCase()] = val;
    });
    return normalized;
  });
  const [isRefreshingPrices, setIsRefreshingPrices] = useState(false);
  const isRefreshingPricesRef = useRef(false);

  // Hash-based Router State
  const [activeTab, setActiveTab] = useState<string>(() => {
    const hash = window.location.hash.replace('#/', '');
    const validTabs = ['dashboard', 'investments', 'portfolio', 'monthly', 'goals', 'reports', 'settings', 'money-tracker'];
    return validTabs.includes(hash) ? hash : 'dashboard';
  });

  // Helper to push state changes to Supabase
  const syncWithCloud = async (
    nextInvs: Investment[],
    nextTxs: Transaction[],
    nextGoals: Goal[],
    nextMoney: MoneyRecord[],
    profileOverride?: UserProfile,
    nextDividends?: Dividend[]
  ): Promise<boolean> => {
    try {
      const success = await saveFridayTrackData({
        investments: nextInvs,
        transactions: nextTxs,
        goals: nextGoals,
        money_records: nextMoney,
        dividends: nextDividends !== undefined ? nextDividends : dividends,
        preferences: {
          theme,
          currency,
          monthlyTarget,
          userProfile: profileOverride || userProfile
        }
      });
      if (success) {
        setLastSyncedAt(new Date().toISOString());
      }
      return success;
    } catch (err: any) {
      console.error('Cloud synchronization error:', err);
      showToast(err.message || 'Failed to sync with FridayTrack cloud database.', 'warning');
      return false;
    }
  };

  const updateUserProfile = async (profile: UserProfile): Promise<boolean> => {
    setUserProfileState(profile);
    storage.set('user_profile_pref', profile);
    if (profile.currency !== currency) {
      setCurrencyState(profile.currency);
      storage.set('currency_pref', profile.currency);
    }
    const success = await syncWithCloud(investments, transactions, goals, moneyRecords, profile);
    if (success) {
      showToast('Profile updated successfully!', 'success');
    }
    setIsEditProfileOpen(false);
    return success;
  };

  // Initial cloud loading and migration flow
  useEffect(() => {
    let active = true;

    const initData = async () => {
      try {
        const cloudData = await loadFridayTrackData();
        if (!active) return;

        if (cloudData) {
          setInvestments(cloudData.investments);
          setTransactions(cloudData.transactions);
          setGoals(cloudData.goals);
          setMoneyRecords(cloudData.money_records);
          if (cloudData.dividends) {
            setDividends(cloudData.dividends);
          }

          if (cloudData.preferences) {
            const prefs = cloudData.preferences;
            if (prefs.theme && (prefs.theme === 'dark' || prefs.theme === 'light')) {
              setTheme(prefs.theme);
            }
            if (prefs.currency && (prefs.currency === 'INR' || prefs.currency === 'USD' || prefs.currency === 'EUR')) {
              setCurrencyState(prefs.currency);
            }
            if (typeof prefs.monthlyTarget === 'number') {
              setMonthlyTargetState(prefs.monthlyTarget);
            }
            if (prefs.userProfile && typeof prefs.userProfile === 'object') {
              setUserProfileState(prefs.userProfile);
              storage.set('user_profile_pref', prefs.userProfile);
            }
          }
        }

        // Local storage one-time migration check
        const isMigrated = localStorage.getItem('supabase_migrated_v1') === 'true';
        if (!isMigrated) {
          const localInvs = storage.get<Investment[]>('investments', []).filter(i => !i.isDemo);
          const localTxs = storage.get<Transaction[]>('transactions', []).filter(t => !t.isDemo);
          const localGoals = storage.get<Goal[]>('goals', []).filter(g => !g.isDemo);
          const localMoneyRaw = storage.get<any[]>('moneyTracker', []) || storage.get<any[]>('money_records', []);
          const localDividends = storage.get<Dividend[]>('fridaytrack_dividends', []).filter(d => !d.isDemo);
          const hasLocalRealData = localInvs.length > 0 || localTxs.length > 0 || localGoals.length > 0 || localMoneyRaw.some(m => !m.isDemo) || localDividends.length > 0;

          if (hasLocalRealData) {
            showToast('Syncing local data with cloud...', 'info');
            const migrationResult = await migrateLocalStorageToSupabase();
            if (migrationResult.success) {
              showToast('Sync complete! Local data is now secured in the cloud.', 'success');
              const updatedCloud = await loadFridayTrackData();
              if (updatedCloud && active) {
                setInvestments(updatedCloud.investments);
                setTransactions(updatedCloud.transactions);
                setGoals(updatedCloud.goals);
                setMoneyRecords(updatedCloud.money_records);
                if (updatedCloud.dividends) {
                  setDividends(updatedCloud.dividends);
                }
              }
            } else {
              showToast(`Local sync warning: ${migrationResult.message}`, 'warning');
            }
          } else {
            localStorage.setItem('supabase_migrated_v1', 'true');
          }
        }
      } catch (err: any) {
        console.error('Initial data load failed:', err);
        showToast('Failed to load cloud profile. Operating in local mode.', 'warning');
      } finally {
        if (active) {
          setIsCloudDataLoading(false);
        }
      }
    };

    initData();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
    storage.set('theme_pref', theme);
  }, [theme]);

  // Handle toast auto-dismiss
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => {
        setToast(null);
      }, 3500);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  // Handle routing state on hash change
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace('#/', '');
      const validTabs = ['dashboard', 'investments', 'portfolio', 'monthly', 'goals', 'reports', 'settings', 'money-tracker'];
      if (validTabs.includes(hash)) {
        setActiveTab(hash);
      } else if (hash === '') {
        setActiveTab('dashboard');
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const navigateTo = (tab: string) => {
    window.location.hash = `#/${tab}`;
    setActiveTab(tab);
  };

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    storage.set('theme_pref', nextTheme);
    saveFridayTrackData({
      investments,
      transactions,
      goals,
      money_records: moneyRecords,
      preferences: { theme: nextTheme, currency, monthlyTarget }
    }).catch(err => console.error('Failed to sync theme preference:', err));
  };

  const setCurrency = (curr: 'INR' | 'USD' | 'EUR') => {
    setCurrencyState(curr);
    storage.set('currency_pref', curr);
    saveFridayTrackData({
      investments,
      transactions,
      goals,
      money_records: moneyRecords,
      preferences: { theme, currency: curr, monthlyTarget }
    }).catch(err => console.error('Failed to sync currency preference:', err));
  };

  const setMonthlyTarget = (target: number) => {
    setMonthlyTargetState(target);
    storage.set('monthly_target_pref', target);
    saveFridayTrackData({
      investments,
      transactions,
      goals,
      money_records: moneyRecords,
      preferences: { theme, currency, monthlyTarget: target }
    }).catch(err => console.error('Failed to sync monthly target preference:', err));
  };

  const showToast = (message: string, type: 'success' | 'info' | 'warning' = 'info') => {
    setToast({ message, type });
  };

  const hideToast = () => {
    setToast(null);
  };

  // CRUD for Investments (User additions set isDemo: false and default owner to Me)
  const addInvestment = async (inv: Omit<Investment, 'id'>) => {
    const buyDate = normalizeYMDString(inv.buyDate || inv.purchaseDate) || formatYMDDate(new Date());
    const category = inv.category || inv.assetType || 'Stocks';

    const existingLogoUrl = (inv.logoUrl || inv.logo_url || '').trim();
    const effectiveProvider =
      inv.broker === 'Other' && inv.customBroker ? inv.customBroker : inv.broker;
    const logoResolution = resolveCompanyLogo({
      name: inv.assetName,
      symbol: inv.symbol,
      isin: inv.isin,
      exchange: inv.exchange,
      assetType: category,
      provider: effectiveProvider,
      broker: inv.broker,
      customBroker: inv.customBroker,
      logoUrl: existingLogoUrl || undefined,
    });
    const resolvedLogoUrl = existingLogoUrl || logoResolution.url || undefined;
    if (resolvedLogoUrl) {
      saveCompanyLogo(
        {
          name: inv.assetName,
          symbol: inv.symbol,
          isin: inv.isin,
          exchange: inv.exchange,
          assetType: category,
          provider: effectiveProvider,
        },
        resolvedLogoUrl
      );
    }

    const newInv: Investment = {
      ...inv,
      id: generateId(),
      logoUrl: resolvedLogoUrl,
      category,
      assetType: category,
      buyDate,
      purchaseDate: buyDate,
      quantity: inv.quantity ?? 1,
      buyPrice: inv.buyPrice ?? 0,
      currentPrice: (category === 'Stocks' || category === 'ETFs' || isDigitalGoldOrSilverType(category)) ? inv.currentPrice : (inv.currentPrice ?? inv.buyPrice ?? 0),
      charges: inv.charges ?? 0,
      owner: inv.owner || 'Me',
      isDemo: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const txAmount =
      typeof inv.investedAmount === 'number' && inv.investedAmount > 0
        ? inv.investedAmount
        : isDigitalGoldOrSilverType(category)
          ? (newInv.buyPrice > 0 ? newInv.quantity * newInv.buyPrice : 0)
          : newInv.quantity * newInv.buyPrice;

    const firstTx: Transaction = {
      id: generateId(),
      investmentId: newInv.id,
      type: 'BUY',
      quantity: newInv.quantity,
      price: newInv.buyPrice,
      amount: txAmount,
      charges: newInv.charges,
      date: buyDate,
      notes: 'Initial purchase',
      reference: (inv as any).reference || undefined,
      provider: effectiveProvider || undefined,
      isDemo: false,
      createdAt: new Date().toISOString()
    };

    const nextInvs = [...investments, newInv];
    const nextTxs = [...transactions, firstTx];

    const success = await syncWithCloud(nextInvs, nextTxs, goals, moneyRecords);
    if (success) {
      setInvestments(nextInvs);
      setTransactions(nextTxs);
      showToast('Investment added successfully!', 'success');
    }
  };

  const updateInvestment = async (updated: Investment) => {
    const category = updated.category || updated.assetType || 'Stocks';
    const nextInvs = investments.map(inv => {
      if (inv.id === updated.id) {
        const preservedLogo =
          (updated.logoUrl || updated.logo_url || '').trim() ||
          (inv.logoUrl || inv.logo_url || '').trim() ||
          resolveCompanyLogo({
            name: updated.assetName,
            symbol: updated.symbol,
            isin: updated.isin,
            exchange: updated.exchange,
            assetType: category,
            provider: updated.broker === 'Other' && updated.customBroker ? updated.customBroker : updated.broker,
          }).url ||
          undefined;

        return {
          ...inv,
          ...updated,
          logoUrl: preservedLogo,
          updatedAt: new Date().toISOString()
        };
      }
      return inv;
    });

    const buyDate = normalizeYMDString(updated.buyDate || updated.purchaseDate) || formatYMDDate(new Date());
    const parentTxs = transactions.filter(t => t.investmentId === updated.id);
    const initialTx = parentTxs.find(t => t.type === 'BUY');
    const amt = computeUpdatedInitialTransactionAmount({
      category,
      quantity: updated.quantity,
      buyPrice: updated.buyPrice,
      investedAmount: updated.investedAmount,
      existingTxAmount: initialTx?.amount,
    });
    let nextTxs = [...transactions];

    const updatedProvider =
      updated.broker === 'Other' && updated.customBroker ? updated.customBroker : updated.broker;

    if (initialTx && parentTxs.length <= 1) {
      nextTxs = transactions.map(t => {
        if (t.id === initialTx.id) {
          const updatedTxPrice = isDigitalGoldOrSilverType(category)
            ? (updated.buyPrice ?? 0)
            : updated.buyPrice;
          return {
            ...t,
            quantity: updated.quantity,
            price: updatedTxPrice,
            amount: amt,
            charges: updated.charges ?? 0,
            date: buyDate,
            reference: updated.reference ?? t.reference,
            provider: updatedProvider || t.provider,
            notes: updated.notes ?? t.notes,
            isDemo: !!updated.isDemo
          };
        }
        return t;
      });
    } else if (!initialTx) {
      const firstTx: Transaction = {
        id: generateId(),
        investmentId: updated.id,
        type: 'BUY',
        quantity: updated.quantity,
        price: updated.buyPrice,
        amount: amt,
        charges: updated.charges ?? 0,
        date: buyDate,
        notes: 'Initial purchase',
        reference: updated.reference || undefined,
        provider: updatedProvider || undefined,
        isDemo: !!updated.isDemo,
        createdAt: new Date().toISOString()
      };
      nextTxs.push(firstTx);
    }

    const success = await syncWithCloud(nextInvs, nextTxs, goals, moneyRecords);
    if (success) {
      setInvestments(nextInvs);
      setTransactions(nextTxs);
      showToast('Investment updated successfully!', 'success');
    }
  };

  const deleteInvestment = async (id: string) => {
    const nextInvs = investments.filter(inv => inv.id !== id);
    const nextTxs = transactions.filter(tx => tx.investmentId !== id);

    const success = await syncWithCloud(nextInvs, nextTxs, goals, moneyRecords);
    if (success) {
      setInvestments(nextInvs);
      setTransactions(nextTxs);
      showToast('Investment removed successfully.', 'info');
    }
  };

  // CRUD for Transactions
  const addTransaction = async (tx: Omit<Transaction, 'id' | 'createdAt'>) => {
    const newTx: Transaction = {
      ...tx,
      id: generateId(),
      createdAt: new Date().toISOString()
    };
    let nextTxs = [...transactions, newTx];

    // Ensure legacy parent investment has its initial BUY transaction created in database
    const initialTx = transactions.find(t => t.investmentId === tx.investmentId && t.type === 'BUY');
    if (!initialTx) {
      const parentInv = investments.find(inv => inv.id === tx.investmentId);
      if (parentInv) {
        const buyDate = parentInv.buyDate || parentInv.purchaseDate || new Date().toISOString().split('T')[0];
        const category = parentInv.category || parentInv.assetType || 'Stocks';
        let amt = 0;
        if (category === 'Mutual Funds') {
          amt = parentInv.investedAmount ?? (parentInv.quantity * parentInv.buyPrice);
        } else if (category === 'IPOs') {
          amt = parentInv.investedAmount ?? (parentInv.quantity * parentInv.buyPrice);
        } else {
          amt = parentInv.quantity * parentInv.buyPrice;
        }
        const firstTx: Transaction = {
          id: generateId(),
          investmentId: parentInv.id,
          type: 'BUY',
          quantity: parentInv.quantity,
          price: parentInv.buyPrice,
          amount: amt,
          charges: parentInv.charges ?? 0,
          date: buyDate,
          notes: 'Initial purchase',
          isDemo: !!parentInv.isDemo,
          createdAt: new Date().toISOString()
        };
        // Insert initial transaction before the new one
        nextTxs = [firstTx, ...nextTxs];
      }
    }

    const nextInvs = investments.map(inv => {
      if (inv.id === tx.investmentId) {
        const parentTxs = nextTxs.filter(t => t.investmentId === inv.id);
        const metrics = calculateHoldingMetrics(inv, parentTxs, marketPrices);
        const isCommodity = isDigitalGoldOrSilverType(inv.category || inv.assetType);
        return {
          ...inv,
          quantity: metrics.quantity,
          buyPrice: metrics.buyPrice,
          investedAmount: metrics.investedAmount,
          ...(isCommodity ? {
            weightGrams: metrics.quantity,
            weightStorageUnit: 'g' as const,
            buyPricePerGram: metrics.buyPrice > 0 ? metrics.buyPrice : undefined,
          } : {}),
          updatedAt: new Date().toISOString()
        };
      }
      return inv;
    });

    const success = await syncWithCloud(nextInvs, nextTxs, goals, moneyRecords);
    if (success) {
      setInvestments(nextInvs);
      setTransactions(nextTxs);
      showToast('Transaction added successfully!', 'success');
    }
  };

  const deleteTransaction = async (id: string) => {
    const txToDelete = transactions.find(t => t.id === id);
    const nextTxs = transactions.filter(t => t.id !== id);

    let nextInvs = [...investments];
    if (txToDelete) {
      nextInvs = investments.map(inv => {
        if (inv.id === txToDelete.investmentId) {
          const parentTxs = nextTxs.filter(t => t.investmentId === inv.id);
          const metrics = calculateHoldingMetrics(inv, parentTxs, marketPrices);
          const isCommodity = isDigitalGoldOrSilverType(inv.category || inv.assetType);
          return {
            ...inv,
            quantity: metrics.quantity,
            buyPrice: metrics.buyPrice,
            investedAmount: metrics.investedAmount,
            ...(isCommodity ? {
              weightGrams: metrics.quantity,
              weightStorageUnit: 'g' as const,
              buyPricePerGram: metrics.buyPrice > 0 ? metrics.buyPrice : undefined,
            } : {}),
            updatedAt: new Date().toISOString()
          };
        }
        return inv;
      });
    }

    const success = await syncWithCloud(nextInvs, nextTxs, goals, moneyRecords);
    if (success) {
      setInvestments(nextInvs);
      setTransactions(nextTxs);
      showToast('Transaction deleted successfully.', 'info');
    }
  };

  const updateTransaction = async (updated: Transaction) => {
    const nextTxs = transactions.map(t => t.id === updated.id ? updated : t);

    const nextInvs = investments.map(inv => {
      if (inv.id === updated.investmentId) {
        const parentTxs = nextTxs.filter(t => t.investmentId === inv.id);
        const metrics = calculateHoldingMetrics(inv, parentTxs, marketPrices);
        const isCommodity = isDigitalGoldOrSilverType(inv.category || inv.assetType);
        return {
          ...inv,
          quantity: metrics.quantity,
          buyPrice: metrics.buyPrice,
          investedAmount: metrics.investedAmount,
          ...(isCommodity ? {
            weightGrams: metrics.quantity,
            weightStorageUnit: 'g' as const,
            buyPricePerGram: metrics.buyPrice > 0 ? metrics.buyPrice : undefined,
          } : {}),
          updatedAt: new Date().toISOString()
        };
      }
      return inv;
    });

    const success = await syncWithCloud(nextInvs, nextTxs, goals, moneyRecords);
    if (success) {
      setInvestments(nextInvs);
      setTransactions(nextTxs);
      showToast('Transaction updated successfully!', 'success');
    }
  };

  // CRUD for Goals (automatically set owner = "Me" and isDemo = false)
  const addGoal = async (goal: Omit<Goal, 'id'>) => {
    const newGoal: Goal = {
      ...goal,
      id: generateId(),
      owner: 'Me',
      isDemo: false,
      isCompleted: false,
      progressMode: goal.progressMode || 'Manual'
    };
    const nextGoals = [...goals, newGoal];

    const success = await syncWithCloud(investments, transactions, nextGoals, moneyRecords);
    if (success) {
      setGoals(nextGoals);
      showToast('Financial goal created!', 'success');
    }
  };

  const updateGoal = async (updated: Goal) => {
    const nextGoals = goals.map(g => g.id === updated.id ? updated : g);

    const success = await syncWithCloud(investments, transactions, nextGoals, moneyRecords);
    if (success) {
      setGoals(nextGoals);
      showToast('Goal updated successfully!', 'success');
    }
  };

  const deleteGoal = async (id: string) => {
    const nextGoals = goals.filter(g => g.id !== id);

    const success = await syncWithCloud(investments, transactions, nextGoals, moneyRecords);
    if (success) {
      setGoals(nextGoals);
      showToast('Goal deleted.', 'info');
    }
  };

  // CRUD for Money Tracker Records
  const addMoneyRecord = async (payload: Omit<MoneyRecord, 'id' | 'createdAt' | 'updatedAt'>) => {
    const newRecord: MoneyRecord = {
      ...payload,
      id: 'mr_' + Math.random().toString(36).substring(2, 11),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    const nextMoney = [newRecord, ...moneyRecords];

    const success = await syncWithCloud(investments, transactions, goals, nextMoney);
    if (success) {
      setMoneyRecords(nextMoney);
      showToast('Money record added successfully!', 'success');
    }
  };

  const updateMoneyRecord = async (record: MoneyRecord) => {
    const nextMoney = moneyRecords.map(r => r.id === record.id ? { ...record, updatedAt: new Date().toISOString() } : r);

    const success = await syncWithCloud(investments, transactions, goals, nextMoney);
    if (success) {
      setMoneyRecords(nextMoney);
      showToast('Money record updated successfully!', 'success');
    }
  };

  const deleteMoneyRecord = async (id: string) => {
    const nextMoney = moneyRecords.filter(r => r.id !== id);

    const success = await syncWithCloud(investments, transactions, goals, nextMoney);
    if (success) {
      setMoneyRecords(nextMoney);
      showToast('Money record deleted successfully!', 'success');
    }
  };

  const replaceMoneyRecords = async (nextMoney: MoneyRecord[], toastMessage?: string) => {
    const success = await syncWithCloud(investments, transactions, goals, nextMoney);
    if (success) {
      setMoneyRecords(nextMoney);
      if (toastMessage) {
        showToast(toastMessage, 'success');
      }
    }
  };

  const markMoneyRecordReceived = async (id: string) => {
    const nextMoney = moneyRecords.map(r => r.id === id ? {
      ...r,
      amountPaid: r.amount,
      updatedAt: new Date().toISOString()
    } : r);

    const success = await syncWithCloud(investments, transactions, goals, nextMoney);
    if (success) {
      setMoneyRecords(nextMoney);
      showToast('Record marked as fully paid!', 'success');
    }
  };

  // CRUD for Dividend Records
  const addDividend = (
    divData: Omit<Dividend, 'id' | 'createdAt'>,
    reinvestOptions?: ReinvestOptions
  ) => {
    const newId = 'div_' + Math.random().toString(36).substring(2, 11);
    const nowStr = new Date().toISOString();

    const newDividend: Dividend = {
      ...divData,
      id: newId,
      createdAt: nowStr,
      updatedAt: nowStr
    };

    let nextTxs = transactions;
    let nextInvs = investments;

    if (reinvestOptions?.reinvest && reinvestOptions.price && reinvestOptions.price > 0) {
      const parentInv = investments.find(i => i.id === divData.investmentId);
      if (parentInv) {
        const reinvestAmount = divData.netDividend;
        const reinvestPrice = reinvestOptions.price;
        const reinvestQty = Math.floor(reinvestAmount / reinvestPrice) || (reinvestAmount / reinvestPrice);

        const newTx: Omit<Transaction, 'id' | 'createdAt'> = {
          investmentId: parentInv.id,
          type: 'BUY',
          quantity: reinvestQty,
          price: reinvestPrice,
          amount: reinvestAmount,
          charges: 0,
          date: reinvestOptions.buyDate || divData.dividendDate || new Date().toISOString().split('T')[0],
          notes: `Dividend Reinvestment from ${divData.assetName} (Net Dividend: ₹${divData.netDividend})`,
          isDemo: !!divData.isDemo
        };

        const txId = generateId();
        const createdTx: Transaction = {
          ...newTx,
          id: txId,
          createdAt: nowStr
        };

        nextTxs = [createdTx, ...transactions];
        nextInvs = investments.map(inv => {
          if (inv.id === parentInv.id) {
            const parentTxs = nextTxs.filter(t => t.investmentId === inv.id);
            const metrics = calculateHoldingMetrics(inv, parentTxs, marketPrices);
            return {
              ...inv,
              quantity: metrics.quantity,
              buyPrice: metrics.buyPrice,
              investedAmount: metrics.investedAmount,
              updatedAt: nowStr
            };
          }
          return inv;
        });

        setTransactions(nextTxs);
        setInvestments(nextInvs);

        newDividend.reinvested = true;
        newDividend.status = 'Reinvested';
        newDividend.reinvestedInvestmentId = parentInv.id;
      }
    }

    const nextDividends = [newDividend, ...dividends];
    setDividends(nextDividends);
    syncWithCloud(nextInvs, nextTxs, goals, moneyRecords, undefined, nextDividends);
    showToast('Dividend recorded successfully!', 'success');
  };

  const updateDividend = (updatedDiv: Dividend) => {
    const nextDividends = dividends.map(d => d.id === updatedDiv.id ? { ...updatedDiv, updatedAt: new Date().toISOString() } : d);
    setDividends(nextDividends);
    syncWithCloud(investments, transactions, goals, moneyRecords, undefined, nextDividends);
    showToast('Dividend record updated!', 'success');
  };

  const deleteDividend = (id: string) => {
    const nextDividends = dividends.filter(d => d.id !== id);
    setDividends(nextDividends);
    syncWithCloud(investments, transactions, goals, moneyRecords, undefined, nextDividends);
    showToast('Dividend record deleted.', 'info');
  };

  const markDividendPaid = (id: string) => {
    const nextDividends = dividends.map(d => {
      if (d.id === id) {
        return {
          ...d,
          status: 'Paid' as DividendStatus,
          paymentDate: d.paymentDate || new Date().toISOString().split('T')[0],
          updatedAt: new Date().toISOString()
        };
      }
      return d;
    });
    setDividends(nextDividends);
    syncWithCloud(investments, transactions, goals, moneyRecords, undefined, nextDividends);
    showToast('Dividend marked as Paid!', 'success');
  };

  const [isRefreshingDividends, setIsRefreshingDividends] = useState(false);

  const refreshDividendData = async () => {
    if (isRefreshingDividends) return;
    setIsRefreshingDividends(true);
    try {
      const result = await discoverDividendsForHoldings(investments, transactions, dividends);
      setDividends(result.updatedDividends);
      await syncWithCloud(investments, transactions, goals, moneyRecords, undefined, result.updatedDividends);
      if (result.newCount > 0 || result.updatedCount > 0) {
        showToast(result.statusMessage, 'success');
      } else {
        showToast(result.statusMessage, 'info');
      }
    } catch (err) {
      console.error('refreshDividendData error:', err);
      showToast('Unable to update dividend data automatically. Your recorded dividends are intact.', 'warning');
    } finally {
      setIsRefreshingDividends(false);
    }
  };


  // Load Demo Investments Data (State-only)
  const loadDemoData = () => {
    if (window.confirm('Load sample investment data for testing?')) {
      const demoWithFlags = DEFAULT_INVESTMENTS.map(inv => {
        const buyDate = inv.buyDate || inv.purchaseDate || '2026-01-01';
        const category = inv.category || inv.assetType || 'Stocks';
        return {
          ...inv,
          buyDate,
          purchaseDate: buyDate,
          category,
          assetType: category,
          isDemo: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
      });

      // Extract transaction lists from mock items
      const demoTxs: Transaction[] = [];
      demoWithFlags.forEach(inv => {
        if (inv.transactions) {
          inv.transactions.forEach((tx: any, idx: number) => {
            demoTxs.push({
              ...tx,
              id: tx.id || `demo-tx-${inv.id}-${idx}`,
              investmentId: inv.id,
              type: tx.type || 'BUY',
              quantity: tx.quantity ?? 1,
              price: tx.price ?? 0,
              amount: (tx.quantity ?? 1) * (tx.price ?? 0),
              charges: tx.charges ?? 0,
              date: tx.date || inv.buyDate,
              isDemo: true,
              createdAt: new Date().toISOString()
            });
          });
        }
      });

      const demoMoneyRecords: MoneyRecord[] = [
        {
          id: 'demo-mr-1',
          type: 'receive',
          personName: 'Rahul',
          amount: 5000,
          amountPaid: 2000,
          date: '2026-08-20',
          dueDate: '2026-08-30',
          note: 'Emergency loan',
          isDemo: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        },
        {
          id: 'demo-mr-2',
          type: 'receive',
          personName: 'Priya',
          amount: 1500,
          amountPaid: 1500,
          date: '2026-08-15',
          dueDate: '2026-08-25',
          note: 'Dinner split',
          isDemo: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        },
        {
          id: 'demo-mr-3',
          type: 'receive',
          personName: 'Amit',
          amount: 8500,
          amountPaid: 0,
          date: '2026-08-22',
          dueDate: '2026-09-05',
          note: 'Business advance',
          isDemo: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        },
        {
          id: 'demo-mr-4',
          type: 'give',
          personName: 'Sanjay',
          amount: 3000,
          amountPaid: 1000,
          date: '2026-08-18',
          dueDate: '2026-08-28',
          note: 'Office contribution',
          isDemo: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }
      ];

      setInvestments(prev => {
        const withoutDemo = prev.filter(inv => !inv.isDemo);
        return [...withoutDemo, ...demoWithFlags];
      });

      setTransactions(prev => {
        const withoutDemo = prev.filter(tx => !tx.isDemo);
        return [...withoutDemo, ...demoTxs];
      });

      setMoneyRecords(prev => {
        const withoutDemo = prev.filter(r => !r.isDemo);
        return [...withoutDemo, ...demoMoneyRecords];
      });

      setDividends(prev => {
        const withoutDemo = prev.filter(d => !d.isDemo);
        return [...withoutDemo, ...DEFAULT_DIVIDENDS];
      });

      // Force filter to All so loaded demo data is immediately displayed
      setDataTypeFilter('All');
      showToast('Demo dataset loaded successfully.', 'success');
      navigateTo('dashboard');
    }
  };

  // Clear Demo Investments Data (State-only)
  const clearDemoData = () => {
    setInvestments(prev => prev.filter(inv => !inv.isDemo));
    setTransactions(prev => prev.filter(tx => !tx.isDemo));
    setMoneyRecords(prev => prev.filter(r => !r.isDemo));
    setDividends(prev => prev.filter(d => !d.isDemo));
    setDataTypeFilter('Real'); // Toggle filter back to Real Data
    showToast('Demo dataset cleared.', 'info');
  };

  const hasDemoData = investments.some(inv => inv.isDemo);

  // Load Demo Goals (State-only)
  const loadDemoGoals = () => {
    if (window.confirm('Load sample financial goals for testing?')) {
      const demoGoalsWithFlags = DEFAULT_GOALS.map(g => ({
        ...g,
        isDemo: true,
        owner: 'Me' as 'Me' | 'Other',
        progressMode: 'Manual' as const
      }));
      setGoals(prev => {
        const withoutDemo = prev.filter(g => !g.isDemo);
        return [...withoutDemo, ...demoGoalsWithFlags];
      });
      // Force filter to All so loaded demo data is immediately displayed
      setDataTypeFilter('All');
      showToast('Demo goals loaded successfully.', 'success');
      navigateTo('goals');
    }
  };

  // Clear Demo Goals (State-only)
  const clearDemoGoals = () => {
    setGoals(prev => prev.filter(g => !g.isDemo));
    setDataTypeFilter('Real'); // Toggle filter back to Real Data
    showToast('Demo goals cleared.', 'info');
  };

  const hasDemoGoals = goals.some(g => g.isDemo);

  // Clear Database (Syncs empty state to Supabase)
  const clearAllData = async () => {
    if (window.confirm('Wipe all cloud and local data permanently?')) {
      const success = await syncWithCloud([], [], [], [], undefined, []);
      if (success) {
        setInvestments([]);
        setTransactions([]);
        setGoals([]);
        setMoneyRecords([]);
        setDividends([]);
        
        // Remove backups/caches
        storage.remove('investments');
        storage.remove('transactions');
        storage.remove('goals');
        storage.remove('money_records');
        storage.remove('moneyTracker');
        storage.remove('fridaytrack_dividends');
        
        showToast('All database and local data deleted.', 'warning');
        navigateTo('dashboard');
      }
    }
  };

  // Backup - Export Data as JSON
  const exportData = () => {
    try {
      const dataStr = JSON.stringify({
        investments,
        transactions,
        goals,
        moneyRecords,
        dividends,
        preferences: {
          theme,
          currency,
          monthlyTarget
        }
      }, null, 2);

      const blob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `invest_track_backup_${new Date().toISOString().split('T')[0]}.json`;
      link.click();
      URL.revokeObjectURL(url);
      showToast('Backup JSON exported successfully!', 'success');
    } catch {
      showToast('Failed to export backup data.', 'warning');
    }
  };

  // Backup - Import Data from JSON (Syncs imported real records to Supabase)
  const importData = (jsonStr: string): boolean => {
    try {
      const parsed = JSON.parse(jsonStr);
      if (parsed && typeof parsed === 'object') {
        const validInvs = Array.isArray(parsed.investments);
        const validTxs = Array.isArray(parsed.transactions);
        const validGoals = Array.isArray(parsed.goals);

        if (!validInvs && !validTxs && !validGoals) {
          showToast('Invalid backup file structure.', 'warning');
          return false;
        }

        const newInvs = parsed.investments || [];
        const newTxs = parsed.transactions || [];
        const newGoals = parsed.goals || [];
        const newMoneyRecords = migrateMoneyRecords(parsed.moneyRecords || []);
        const newDividends = parsed.dividends || [];

        syncWithCloud(newInvs, newTxs, newGoals, newMoneyRecords, undefined, newDividends).then(success => {
          if (success) {
            setInvestments(newInvs);
            setTransactions(newTxs);
            setGoals(newGoals);
            setMoneyRecords(newMoneyRecords);
            setDividends(newDividends);

            if (parsed.preferences) {
              const prefs = parsed.preferences;
              if (prefs.theme) {
                setTheme(prefs.theme);
                storage.set('theme_pref', prefs.theme);
              }
              if (prefs.currency) {
                setCurrencyState(prefs.currency);
                storage.set('currency_pref', prefs.currency);
              }
              if (prefs.monthlyTarget) {
                setMonthlyTargetState(prefs.monthlyTarget);
                storage.set('monthly_target_pref', prefs.monthlyTarget);
              }
            }

            showToast('Backup restored and cloud synced successfully!', 'success');
            navigateTo('dashboard');
          } else {
            showToast('Restore aborted: cloud synchronization failed.', 'warning');
          }
        }).catch(err => {
          console.error(err);
          showToast('Error syncing restored data to cloud.', 'warning');
        });

        return true;
      }
      showToast('Invalid backup file format.', 'warning');
      return false;
    } catch {
      showToast('Failed to parse backup JSON.', 'warning');
      return false;
    }
  };

  const eligibleMarketHoldings = useMemo(() => {
    return investments
      .filter(inv => {
        if (dataTypeFilter === 'Real' && inv.isDemo) return false;
        if (dataTypeFilter === 'Demo' && !inv.isDemo) return false;
        return (
          (inv.category === 'Stocks' ||
            inv.category === 'ETFs' ||
            (inv.category === 'IPOs' && inv.ipoAllotmentStatus === 'Listed')) &&
          Boolean(inv.symbol?.trim())
        );
      })
      .map(inv => ({
        symbol: inv.symbol!.trim(),
        category: inv.category
      }));
  }, [investments, dataTypeFilter]);

  const eligibleMarketKey = useMemo(() => {
    const keys = eligibleMarketHoldings.map(h => `${h.symbol.toUpperCase()}:${h.category}`);
    return Array.from(new Set(keys)).sort().join('|');
  }, [eligibleMarketHoldings]);

  const eligibleMarketHoldingsRef = useRef(eligibleMarketHoldings);
  eligibleMarketHoldingsRef.current = eligibleMarketHoldings;

  const refreshMarketPrices = useCallback(async () => {
    if (isRefreshingPricesRef.current) return;
    const eligible = eligibleMarketHoldingsRef.current;
    if (eligible.length === 0) return;

    isRefreshingPricesRef.current = true;
    setIsRefreshingPrices(true);
    try {
      const fetched = await fetchMarketPrices(eligible);
      const entries = Object.entries(fetched);
      if (entries.length > 0) {
        setMarketPrices(prev => {
          let changed = false;
          const next = { ...prev };
          entries.forEach(([sym, data]) => {
            const key = sym.toUpperCase();
            const existing = prev[key];
            if (
              !existing ||
              existing.price !== data.price ||
              existing.timestamp !== data.timestamp ||
              existing.status !== 'live'
            ) {
              changed = true;
            }
            next[key] = {
              ...data,
              status: 'live'
            };
          });
          if (!changed) return prev;
          storage.set('market_price_cache', next);
          return next;
        });
      }
    } catch (_) {
      console.error("refreshMarketPrices error:", _);
    } finally {
      isRefreshingPricesRef.current = false;
      setIsRefreshingPrices(false);
    }
  }, []);

  useEffect(() => {
    if (eligibleMarketKey) {
      refreshMarketPrices();
    }

    const timer = setInterval(() => {
      if (isIndianMarketOpen(new Date())) {
        refreshMarketPrices();
      }
    }, 2 * 60 * 1000); // 2-minute polling during market hours

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshMarketPrices();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [eligibleMarketKey, refreshMarketPrices]);

  // Deprecated resetting - clears real records from cloud, initializes local demo
  const resetData = () => {
    if (window.confirm('Reset all values to system default demo data?')) {
      const demoWithFlags = DEFAULT_INVESTMENTS.map(inv => ({
        ...inv,
        isDemo: true,
        buyDate: inv.buyDate || inv.purchaseDate || '2026-01-01',
        purchaseDate: inv.buyDate || inv.purchaseDate || '2026-01-01',
        category: inv.category || inv.assetType || 'Stocks',
        assetType: inv.category || inv.assetType || 'Stocks',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }));

      const demoGoalsWithFlags = DEFAULT_GOALS.map(g => ({
        ...g,
        isDemo: true,
        owner: 'Me' as const,
        progressMode: 'Manual' as const
      }));

      syncWithCloud([], [], [], []).then(success => {
        if (success) {
          setInvestments(demoWithFlags);
          setGoals(demoGoalsWithFlags);
          setMoneyRecords([]);

          storage.set('investments', demoWithFlags);
          storage.set('goals', demoGoalsWithFlags);
          storage.set('money_records', []);
          storage.set('moneyTracker', []);

          showToast('Workspace reset to defaults.', 'info');
          navigateTo('dashboard');
        }
      });
    }
  };

  const formatCurrency = (value: number): string => {
    let locale = 'en-IN';
    let currencyCode = 'INR';

    if (currency === 'USD') {
      locale = 'en-US';
      currencyCode = 'USD';
    } else if (currency === 'EUR') {
      locale = 'de-DE';
      currencyCode = 'EUR';
    }

    try {
      return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: currencyCode,
        minimumFractionDigits: 0,
        maximumFractionDigits: value % 1 === 0 ? 0 : 2,
      }).format(value);
    } catch {
      const symbols = { INR: '₹', USD: '$', EUR: '€' };
      return `${symbols[currency] || '₹'}${value.toLocaleString()}`;
    }
  };

  return (
    <AppContext.Provider
      value={{
        theme,
        toggleTheme,
        currency,
        setCurrency,
        monthlyTarget,
        setMonthlyTarget,
        investments,
        addInvestment,
        updateInvestment,
        deleteInvestment,
        goals,
        addGoal,
        updateGoal,
        deleteGoal,
        transactions,
        addTransaction,
        deleteTransaction,
        updateTransaction,
        moneyRecords,
        addMoneyRecord,
        updateMoneyRecord,
        replaceMoneyRecords,
        deleteMoneyRecord,
        markMoneyRecordReceived,
        dividends,
        addDividend,
        updateDividend,
        deleteDividend,
        markDividendPaid,
        refreshDividendData,
        isRefreshingDividends,
        resetData,
        loadDemoData,
        clearDemoData,
        hasDemoData,
        loadDemoGoals,
        clearDemoGoals,
        hasDemoGoals,
        clearAllData,
        exportData,
        importData,
        formatCurrency,
        toast,
        showToast,
        hideToast,
        activeTab,
        navigateTo,
        ownerFilter,
        setOwnerFilter,
        dataTypeFilter,
        setDataTypeFilter,
        marketPrices,
        refreshMarketPrices,
        isRefreshingPrices,
        isCloudDataLoading,
        lastSyncedAt,
        migrateLocalData,
        isSyncing,
        userProfile,
        updateUserProfile,
        isEditProfileOpen,
        openEditProfile,
        closeEditProfile
      }}
    >
      {children}
    </AppContext.Provider>
  );
};
