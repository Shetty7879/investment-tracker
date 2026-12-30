import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../contexts/AppContext';
import type { Investment, AssetType, BrokerType } from '../types';
import { X, RefreshCw } from 'lucide-react';
import { Stepper } from './stepper';
import { DatePickerField, formatYMDDate, normalizeYMDString, parseYMDDate } from './calendar-9';
import { AssetLogo } from './AssetLogo';
import {
  buildPreciousMetalPayloadFields,
  convertGramsToUnit,
  convertWeightToGrams,
  isDigitalGoldOrSilverType,
  resolveCommodityWeightInGrams,
  validateCommodityModalFields,
  type CommodityWeightUnit,
} from '../utils/commodityForm';
import {
  resolveCompanyLogo,
  refreshCompanyLogo,
  saveCompanyLogo,
  searchKnownCompanies,
  type KnownCompanySuggestion,
} from '../services/companyLogoService';

interface InvestmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  investmentToEdit?: Investment | null;
}

const TYPE_MAPPING: Record<string, AssetType> = {
  'Stock': 'Stocks',
  'ETF': 'ETFs',
  'Mutual Fund': 'Mutual Funds',
  'IPO': 'IPOs',
  'Digital Gold': 'Gold',
  'Digital Silver': 'Silver',
  'Digital Platinum': 'Platinum',
  'Crypto': 'Crypto',
  'Fixed Deposit': 'Fixed Deposits',
  'Bond': 'Bond',
  'Other': 'Other'
};

const REVERSE_TYPE_MAPPING: Record<string, string> = {
  'Stocks': 'Stock',
  'ETFs': 'ETF',
  'Mutual Funds': 'Mutual Fund',
  'IPOs': 'IPO',
  'Gold': 'Digital Gold',
  'Silver': 'Digital Silver',
  'Platinum': 'Digital Platinum',
  'Crypto': 'Crypto',
  'Fixed Deposits': 'Fixed Deposit',
  'Bond': 'Bond',
  'Other': 'Other'
};

const VALID_TYPES = [
  'Stock', 'ETF', 'Mutual Fund', 'IPO', 'Digital Gold',
  'Digital Silver', 'Digital Platinum', 'Crypto', 'Fixed Deposit', 'Bond', 'Other'
];
const VALID_BROKERS: BrokerType[] = ['Dhan', 'Lemon', 'Univest', 'PhonePe', 'Google Pay', 'Paytm', 'FamPay', 'Groww', 'Bank', 'Other'];

const ALLOTMENT_STATUSES = ['Applied', 'Allotted', 'Not Allotted'] as const;
type AllotmentStatusType = typeof ALLOTMENT_STATUSES[number];

const PLACEHOLDERS: Record<string, string> = {
  'Stock': 'e.g. Reliance Industries',
  'ETF': 'e.g. Tata Gold ETF',
  'Digital Gold': 'e.g. Digital Gold',
  'Digital Silver': 'e.g. Digital Silver',
  'Digital Platinum': 'e.g. Digital Platinum',
  'IPO': 'e.g. ABC Technologies IPO',
  'Mutual Fund': 'e.g. Parag Parikh Flexi Cap Fund',
  'Crypto': 'e.g. Bitcoin',
  'Fixed Deposit': 'e.g. SBI Fixed Deposit',
  'Bond': 'e.g. NHAI Bond',
  'Other': 'e.g. Real Estate, Artwork'
};

const inputClass = (error?: string) =>
  `w-full min-h-[44px] rounded-xl border ${
    error
      ? 'border-red-500 focus:ring-red-500/10'
      : 'border-slate-200 dark:border-slate-800 focus:border-indigo-500 focus:ring-indigo-500/10'
  } bg-transparent py-2.5 px-3.5 text-sm outline-none focus:ring-4 text-slate-900 dark:text-white transition-all`;

export const InvestmentModal: React.FC<InvestmentModalProps> = ({
  isOpen,
  onClose,
  investmentToEdit
}) => {
  const { addInvestment, updateInvestment, formatCurrency, transactions } = useApp();
  const formRef = useRef<HTMLFormElement>(null);
  const transactionsRef = useRef(transactions);
  transactionsRef.current = transactions;

  // ── Common fields ──────────────────────────────────────────────────
  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [isin, setIsin] = useState('');
  const [exchange, setExchange] = useState('NSE');
  const [logoUrl, setLogoUrl] = useState('');
  const [type, setType] = useState('Stock');
  const [customType, setCustomType] = useState('');
  const [broker, setBroker] = useState<BrokerType>('Dhan');
  const [customBroker, setCustomBroker] = useState('');
  const [quantity, setQuantity] = useState('');
  const [buyPrice, setBuyPrice] = useState('');
  const getTodayYMD = () => formatYMDDate(new Date());
  const fdSkipNextAutoCalcRef = useRef(false);

  const [buyDate, setBuyDate] = useState(getTodayYMD);
  const [notes, setNotes] = useState('');

  // ── Mutual Fund-specific fields ───────────────────────────────────
  const [mfInvestmentAmount, setMfInvestmentAmount] = useState('');
  const [mfNav, setMfNav] = useState('');
  const [mfUnits, setMfUnits] = useState('');
  const [mfEditHistory, setMfEditHistory] = useState<('amount' | 'nav' | 'units')[]>(['amount', 'nav', 'units']);

  // ── Commodity-specific fields ──────────────────────────────────────
  const [currentPricePerGram, setCurrentPricePerGram] = useState('');
  const [manuallyEnteredInvestedAmount, setManuallyEnteredInvestedAmount] = useState('');
  const [manuallyEnteredCurrentValue, setManuallyEnteredCurrentValue] = useState('');
  const [weightUnit, setWeightUnit] = useState<CommodityWeightUnit>('g');
  const [commodityCharges, setCommodityCharges] = useState('0');
  const [commodityReference, setCommodityReference] = useState('');

  // ── Fixed Deposit-specific fields ─────────────────────────────────
  const [fdPrincipalAmount, setFdPrincipalAmount] = useState('');
  const [fdInterestRate, setFdInterestRate] = useState('');
  const [fdTenureYears, setFdTenureYears] = useState('0');
  const [fdTenureMonths, setFdTenureMonths] = useState('0');
  const [fdTenureDays, setFdTenureDays] = useState('0');
  const [fdMaturityAmount, setFdMaturityAmount] = useState('');
  const [fdMaturityDate, setFdMaturityDate] = useState('');
  const [fdCompoundingFrequency, setFdCompoundingFrequency] = useState<'Monthly' | 'Quarterly' | 'Half-Yearly' | 'Yearly'>('Quarterly');

  // Auto-calculate FD Maturity Date when Start Date or Tenure changes
  React.useEffect(() => {
    if (fdSkipNextAutoCalcRef.current) {
      fdSkipNextAutoCalcRef.current = false;
      return;
    }
    if (type === 'Fixed Deposit' && buyDate) {
      const y = parseInt(fdTenureYears || '0', 10);
      const m = parseInt(fdTenureMonths || '0', 10);
      const d = parseInt(fdTenureDays || '0', 10);
      if (!isNaN(y) && !isNaN(m) && !isNaN(d) && (y > 0 || m > 0 || d > 0)) {
        const date = parseYMDDate(buyDate);
        if (date) {
          if (y > 0) date.setFullYear(date.getFullYear() + y);
          if (m > 0) date.setMonth(date.getMonth() + m);
          if (d > 0) date.setDate(date.getDate() + d);
          setFdMaturityDate(formatYMDDate(date));
        }
      }
    }
  }, [type, buyDate, fdTenureYears, fdTenureMonths, fdTenureDays]);

  const handleMfFieldChange = (field: 'amount' | 'nav' | 'units', val: string) => {
    // 1. Update the field's own state immediately
    if (field === 'amount') {
      setMfInvestmentAmount(val);
    } else if (field === 'nav') {
      setMfNav(val);
      setBuyPrice(val);
    } else if (field === 'units') {
      setMfUnits(val);
      setQuantity(val);
    }

    // 2. Update edit history
    const nextHistory = [field, ...mfEditHistory.filter(f => f !== field)];
    setMfEditHistory(nextHistory);

    // 3. Determine values for calculation
    const currentValues = {
      amount: field === 'amount' ? val : mfInvestmentAmount,
      nav: field === 'nav' ? val : mfNav,
      units: field === 'units' ? val : mfUnits
    };

    const activeField = nextHistory[0];     // The one currently being edited (user input)
    const secondaryField = nextHistory[1];  // The other user-defined input
    const dependentField = nextHistory[2];  // The field to be calculated

    const vActive = parseFloat(currentValues[activeField]);
    const vSecondary = parseFloat(currentValues[secondaryField]);

    if (isNaN(vActive) || isNaN(vSecondary) || vActive <= 0 || vSecondary <= 0) {
      // If either input is invalid or <= 0, we don't calculate dependent fields aggressively.
      // E.g., if typing "0." or intermediate empty states, do not trigger NaN/Infinity updates.
      return;
    }

    // 4. Calculate dependent field
    if (dependentField === 'amount') {
      // amount = nav * units
      const computedVal = vActive * vSecondary;
      setMfInvestmentAmount(computedVal.toFixed(2));
    } else if (dependentField === 'units') {
      // units = amount / nav
      const amtVal = activeField === 'amount' ? vActive : vSecondary;
      const navVal = activeField === 'nav' ? vActive : vSecondary;
      if (navVal > 0) {
        const computedVal = amtVal / navVal;
        const unitsStr = computedVal.toFixed(4);
        setMfUnits(unitsStr);
        setQuantity(unitsStr);
      }
    } else if (dependentField === 'nav') {
      // nav = amount / units
      const amtVal = activeField === 'amount' ? vActive : vSecondary;
      const unitsVal = activeField === 'units' ? vActive : vSecondary;
      if (unitsVal > 0) {
        const computedVal = amtVal / unitsVal;
        const navStr = computedVal.toFixed(4);
        setMfNav(navStr);
        setBuyPrice(navStr);
      }
    }
  };

  const handleMfAmountChange = (val: string) => {
    handleMfFieldChange('amount', val);
  };

  const handleMfNavChange = (val: string) => {
    handleMfFieldChange('nav', val);
  };

  const handleMfUnitsChange = (val: string) => {
    handleMfFieldChange('units', val);
  };

  // ── IPO-specific fields ────────────────────────────────────────────
  const [priceLow, setPriceLow] = useState('');
  const [priceHigh, setPriceHigh] = useState('');
  const [finalAllotmentPrice, setFinalAllotmentPrice] = useState('');
  const [appliedLots, setAppliedLots] = useState('');
  const [sharesPerLot, setSharesPerLot] = useState('');
  const [allottedLots, setAllottedLots] = useState('');
  const [allotmentStatus, setAllotmentStatus] = useState<AllotmentStatusType>('Applied');
  const [applicationDate, setApplicationDate] = useState(getTodayYMD);
  const [listingDate, setListingDate] = useState('');

  // ── UI state ───────────────────────────────────────────────────────
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isRefreshingLogo, setIsRefreshingLogo] = useState(false);

  const isIPO = type === 'IPO';

  const companySuggestions = useMemo(() => {
    if (investmentToEdit) return [];
    return searchKnownCompanies(name, type, 6);
  }, [name, type, investmentToEdit]);

  const liveLogoPreview = useMemo(() => {
    const providerName = broker === 'Other' ? customBroker.trim() : broker;
    return resolveCompanyLogo({
      name,
      symbol,
      isin,
      exchange,
      assetType: TYPE_MAPPING[type] || type,
      provider: providerName,
      broker,
      customBroker: customBroker.trim() || undefined,
      logoUrl: logoUrl.trim() || undefined,
    });
  }, [name, symbol, isin, exchange, type, broker, customBroker, logoUrl]);

  const handleSelectSuggestion = (item: KnownCompanySuggestion) => {
    setName(item.name);
    if (item.symbol) setSymbol(item.symbol);
    if (item.isin) setIsin(item.isin);
    if (item.exchange) setExchange(item.exchange);
    const resolved = resolveCompanyLogo({
      name: item.name,
      symbol: item.symbol,
      isin: item.isin,
      exchange: item.exchange,
      assetType: item.assetType || TYPE_MAPPING[type] || type,
    });
    setLogoUrl(resolved.url || '');
    setShowSuggestions(false);
  };

  const handleRefreshLogo = async () => {
    if (!name.trim() && !symbol.trim() && !isin.trim()) return;
    setIsRefreshingLogo(true);
    try {
      const refreshed = await refreshCompanyLogo({
        name,
        symbol,
        isin,
        exchange,
        assetType: TYPE_MAPPING[type] || type,
      });
      setLogoUrl(refreshed.url || '');
    } finally {
      setIsRefreshingLogo(false);
    }
  };

  // ── Pre-fill / reset on open ───────────────────────────────────────
  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    setIsSubmitting(false);
    setMfEditHistory(['amount', 'nav', 'units']);

    // Reset scroll position to top when modal opens
    if (formRef.current) {
      formRef.current.scrollTop = 0;
    }
    setTimeout(() => {
      if (formRef.current) {
        formRef.current.scrollTop = 0;
      }
    }, 0);

    if (investmentToEdit) {
      const mappedType =
        REVERSE_TYPE_MAPPING[investmentToEdit.category] ||
        REVERSE_TYPE_MAPPING[investmentToEdit.assetType] ||
        'Other';
      const resolvedType = VALID_TYPES.includes(mappedType) ? mappedType : 'Other';
      setType(resolvedType);
      setName(investmentToEdit.assetName || '');
      setSymbol(investmentToEdit.symbol || '');
      setIsin(investmentToEdit.isin || '');
      setExchange(investmentToEdit.exchange || 'NSE');
      setLogoUrl(investmentToEdit.logoUrl || investmentToEdit.logo_url || '');

      const storedBroker = investmentToEdit.broker as BrokerType;
      setBroker(VALID_BROKERS.includes(storedBroker) ? storedBroker : 'Other');
      setCustomBroker(investmentToEdit.customBroker || '');
      setCustomType(investmentToEdit.customAssetType || '');
      setNotes(investmentToEdit.notes || '');

      if (resolvedType === 'IPO') {
        // Restore IPO-specific fields with fallbacks for legacy records
        const legacyPrice = (investmentToEdit.issuePrice ?? investmentToEdit.ipoAllotmentPrice ?? investmentToEdit.buyPrice ?? '').toString();
        const storedPriceLow = (investmentToEdit.priceLow ?? '').toString();
        const storedPriceHigh = (investmentToEdit.priceHigh ?? '').toString();

        setPriceLow(storedPriceLow || legacyPrice);
        setPriceHigh(storedPriceHigh || legacyPrice);
        setFinalAllotmentPrice(
          (investmentToEdit.ipoAllotmentPrice ?? investmentToEdit.issuePrice ?? investmentToEdit.buyPrice ?? '').toString()
        );

        setAppliedLots(
          (investmentToEdit.appliedLots ?? investmentToEdit.ipoLotsApplied ?? '').toString()
        );
        setSharesPerLot(
          (investmentToEdit.sharesPerLot ?? '').toString()
        );
        setAllottedLots(
          (investmentToEdit.allottedLots ?? investmentToEdit.ipoQuantityAllotted ?? '').toString()
        );
        // Map legacy ipoAllotmentStatus values to new simplified set
        const legacyStatus = investmentToEdit.allotmentStatus || (investmentToEdit.ipoAllotmentStatus as string) || 'Applied';
        const statusMap: Record<string, AllotmentStatusType> = {
          'Applied': 'Applied',
          'Allotted': 'Allotted',
          'Partially Allotted': 'Allotted',
          'Listed': 'Allotted',
          'Sold': 'Allotted',
          'Not Allotted': 'Not Allotted',
          'Refunded': 'Not Allotted',
          'Refund Pending': 'Not Allotted',
          'Allocation Pending': 'Applied',
          'Payment Pending': 'Applied',
          'Withdrawn': 'Not Allotted',
        };
        setAllotmentStatus(statusMap[legacyStatus] || 'Applied');
        setApplicationDate(
          normalizeYMDString(
            investmentToEdit.applicationDate || investmentToEdit.buyDate || investmentToEdit.purchaseDate
          ) || getTodayYMD()
        );
        setListingDate(normalizeYMDString(investmentToEdit.listingDate));
        // Reset standard fields (not used for IPO)
        setQuantity('');
        setBuyPrice('');
        setBuyDate(getTodayYMD());
      } else {
        const qtyVal = investmentToEdit.quantity ?? investmentToEdit.units ?? 0;
        const priceVal = investmentToEdit.buyPricePerGram ?? investmentToEdit.buyPrice ?? investmentToEdit.nav ?? 0;

        setQuantity(qtyVal ? qtyVal.toString() : '');
        setBuyPrice(priceVal ? priceVal.toString() : '');
        setBuyDate(
          normalizeYMDString(investmentToEdit.buyDate || investmentToEdit.purchaseDate) || getTodayYMD()
        );

        if (resolvedType === 'Mutual Fund') {
          const mfUnitsVal = investmentToEdit.units !== undefined ? investmentToEdit.units : qtyVal;
          const mfNavVal = investmentToEdit.nav !== undefined ? investmentToEdit.nav : priceVal;
          const mfAmtVal = investmentToEdit.investedAmount !== undefined ? investmentToEdit.investedAmount : (mfUnitsVal * mfNavVal);

          setMfUnits(mfUnitsVal ? mfUnitsVal.toString() : '');
          setMfNav(mfNavVal ? mfNavVal.toString() : '');
          setMfInvestmentAmount(mfAmtVal ? Number(mfAmtVal).toFixed(2) : '');
          setCurrentPricePerGram('');
          setManuallyEnteredInvestedAmount('');
          setManuallyEnteredCurrentValue('');
        } else if (resolvedType === 'Digital Gold' || resolvedType === 'Digital Silver' || resolvedType === 'Digital Platinum') {
          const preferredUnit: CommodityWeightUnit =
            investmentToEdit.weightUnit === 'mg' ? 'mg' : 'g';
          const storedGrams = resolveCommodityWeightInGrams(investmentToEdit);
          const displayWeight = convertGramsToUnit(storedGrams, preferredUnit);
          const existingRate =
            investmentToEdit.buyPricePerGram && investmentToEdit.buyPricePerGram > 0
              ? investmentToEdit.buyPricePerGram
              : investmentToEdit.buyPrice && investmentToEdit.buyPrice > 0
                ? investmentToEdit.buyPrice
                : 0;
          const initialBuyTx = transactionsRef.current.find(
            (t) => t.investmentId === investmentToEdit.id && t.type === 'BUY'
          );

          setMfUnits('');
          setMfNav('');
          setMfInvestmentAmount('');
          setQuantity(displayWeight > 0 ? displayWeight.toString() : '');
          setBuyPrice(existingRate > 0 ? existingRate.toString() : '');
          setCurrentPricePerGram(
            investmentToEdit.currentPricePerGram
              ? investmentToEdit.currentPricePerGram.toString()
              : investmentToEdit.currentPrice
                ? investmentToEdit.currentPrice.toString()
                : ''
          );
          setManuallyEnteredInvestedAmount(
            investmentToEdit.investedAmount !== undefined &&
            investmentToEdit.investedAmount !== null &&
            investmentToEdit.investedAmount > 0
              ? investmentToEdit.investedAmount.toString()
              : ''
          );
          setManuallyEnteredCurrentValue(investmentToEdit.currentValue ? investmentToEdit.currentValue.toString() : '');
          setWeightUnit(preferredUnit);
          setCommodityCharges((investmentToEdit.charges ?? 0).toString());
          setCommodityReference(investmentToEdit.reference || initialBuyTx?.reference || '');
          
          setFdPrincipalAmount('');
          setFdInterestRate('');
          setFdTenureYears('0');
          setFdTenureMonths('0');
          setFdTenureDays('0');
          setFdMaturityAmount('');
          setFdMaturityDate('');
          setFdCompoundingFrequency('Quarterly');
        } else if (resolvedType === 'Fixed Deposit') {
          setMfUnits('');
          setMfNav('');
          setMfInvestmentAmount('');
          setCurrentPricePerGram('');
          setManuallyEnteredInvestedAmount('');
          setManuallyEnteredCurrentValue('');
          setWeightUnit('g');
      setCommodityCharges('0');
      setCommodityReference('');
          
          setFdPrincipalAmount(investmentToEdit.investedAmount ? investmentToEdit.investedAmount.toString() : (investmentToEdit.buyPrice ? investmentToEdit.buyPrice.toString() : ''));
          setFdInterestRate(investmentToEdit.interestRate ? investmentToEdit.interestRate.toString() : '');
          setFdTenureYears(investmentToEdit.tenureYears !== undefined ? investmentToEdit.tenureYears.toString() : '0');
          setFdTenureMonths(investmentToEdit.tenureMonths !== undefined ? investmentToEdit.tenureMonths.toString() : '0');
          setFdTenureDays(investmentToEdit.tenureDays !== undefined ? investmentToEdit.tenureDays.toString() : '0');
          setFdMaturityAmount(investmentToEdit.maturityAmount ? investmentToEdit.maturityAmount.toString() : '');
          const savedMaturity = normalizeYMDString(investmentToEdit.maturityDate);
          fdSkipNextAutoCalcRef.current = Boolean(savedMaturity);
          setFdMaturityDate(savedMaturity);
          setFdCompoundingFrequency(investmentToEdit.compoundingFrequency || 'Quarterly');
        } else {
          setMfUnits('');
          setMfNav('');
          setMfInvestmentAmount('');
          setCurrentPricePerGram('');
          setManuallyEnteredInvestedAmount('');
          setManuallyEnteredCurrentValue('');
        }

        // Clear IPO fields
        setPriceLow('');
        setPriceHigh('');
        setFinalAllotmentPrice('');
        setAppliedLots('');
        setSharesPerLot('');
        setAllottedLots('');
        setAllotmentStatus('Applied');
        setApplicationDate(getTodayYMD());
        setListingDate('');
      }
    } else {
      // New investment – full reset
      setName('');
      setSymbol('');
      setIsin('');
      setExchange('NSE');
      setLogoUrl('');
      setType('Stock');
      setCustomType('');
      setBroker('Dhan');
      setCustomBroker('');
      setQuantity('');
      setBuyPrice('');
      setBuyDate(getTodayYMD());
      setNotes('');
      setWeightUnit('g');
      setCommodityCharges('0');
      setCommodityReference('');
      setFdPrincipalAmount('');
      setFdInterestRate('');
      setFdTenureYears('0');
      setFdTenureMonths('0');
      setFdTenureDays('0');
      setFdMaturityAmount('');
      setFdMaturityDate('');
      setFdCompoundingFrequency('Quarterly');
      setPriceLow('');
      setPriceHigh('');
      setFinalAllotmentPrice('');
      setAppliedLots('');
      setSharesPerLot('');
      setAllottedLots('');
      setAllotmentStatus('Applied');
      setApplicationDate(getTodayYMD());
      setListingDate('');

      setMfUnits('');
      setMfNav('');
      setMfInvestmentAmount('');
      setCurrentPricePerGram('');
      setManuallyEnteredInvestedAmount('');
      setManuallyEnteredCurrentValue('');
    }
  }, [isOpen, investmentToEdit]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // ── Computed values ────────────────────────────────────────────────
  const priceLowNum = parseFloat(priceLow);
  const priceHighNum = parseFloat(priceHigh);
  const finalPriceNum = parseFloat(finalAllotmentPrice);
  const appliedLotsNum = parseFloat(appliedLots);
  const sharesPerLotNum = parseFloat(sharesPerLot);
  const allottedLotsNum = parseFloat(allottedLots);

  // IPO invested amount: only counts if Allotted
  const ipoInvestedAmount =
    allotmentStatus === 'Allotted' &&
    !isNaN(allottedLotsNum) && allottedLotsNum > 0 &&
    !isNaN(sharesPerLotNum) && sharesPerLotNum > 0 &&
    !isNaN(finalPriceNum) && finalPriceNum > 0
      ? allottedLotsNum * sharesPerLotNum * finalPriceNum
      : 0;

  // Applied amount (for display only) using the upper price (priceHigh)
  const ipoAppliedAmount =
    !isNaN(appliedLotsNum) && appliedLotsNum > 0 &&
    !isNaN(sharesPerLotNum) && sharesPerLotNum > 0 &&
    !isNaN(priceHighNum) && priceHighNum > 0
      ? appliedLotsNum * sharesPerLotNum * priceHighNum
      : 0;

  // Standard qty * price
  const qtyNum = parseFloat(quantity);
  const priceNum = parseFloat(buyPrice);
  const standardInvestedAmount =
    !isNaN(qtyNum) && !isNaN(priceNum) && qtyNum > 0 && priceNum > 0
      ? qtyNum * priceNum
      : 0;

  // ── Handlers ───────────────────────────────────────────────────────
  const handleTypeChange = (val: string) => {
    setType(val);
    if (val !== 'Other') setCustomType('');

    setMfInvestmentAmount('');
    setMfNav('');
    setMfUnits('');
    setQuantity('');
    setBuyPrice('');
  };

  const handleBrokerChange = (val: BrokerType) => {
    setBroker(val);
    if (val !== 'Other') setCustomBroker('');
  };

  // ── Validation ─────────────────────────────────────────────────────
  const validate = () => {
    const errs: Record<string, string> = {};

    if (type === 'Other') {
      if (!name.trim()) {
        errs.name = 'Asset description / details is required.';
      } else if (name.trim().toLowerCase() === 'other') {
        errs.name = 'Investment Name cannot be "Other". Please describe the specific asset.';
      }
      if (!customType.trim()) {
        errs.customType = 'Investment Name is required.';
      }
    } else if (isIPO) {
      if (!name.trim()) {
        errs.name = 'IPO / Company Name is required.';
      }
    } else {
      if (!name.trim()) {
        errs.name = 'Investment Name is required.';
      }
    }

    if (!type) errs.type = 'Investment Type is required.';
    if (!broker) errs.broker = 'Broker / Platform is required.';
    if (broker === 'Other' && !customBroker.trim()) errs.customBroker = 'Please specify the platform.';

    if (isIPO) {
      if (!priceLow || isNaN(priceLowNum) || priceLowNum <= 0)
        errs.priceLow = 'Lower Price must be greater than 0.';
      if (!priceHigh || isNaN(priceHighNum) || priceHighNum <= 0)
        errs.priceHigh = 'Upper Price must be greater than 0.';
      if (priceLow && priceHigh && priceLowNum > priceHighNum)
        errs.priceHigh = 'Upper Price cannot be less than Lower Price.';
      if (!appliedLots || isNaN(appliedLotsNum) || appliedLotsNum <= 0)
        errs.appliedLots = 'Applied Lots must be greater than 0.';
      if (!sharesPerLot || isNaN(sharesPerLotNum) || sharesPerLotNum <= 0)
        errs.sharesPerLot = 'Shares per Lot must be greater than 0.';
      if (allotmentStatus === 'Allotted') {
        if (allottedLots === '' || isNaN(allottedLotsNum) || allottedLotsNum < 0)
          errs.allottedLots = 'Allotted Lots must be 0 or more.';
        else if (!isNaN(appliedLotsNum) && allottedLotsNum > appliedLotsNum)
          errs.allottedLots = 'Allotted Lots cannot exceed Applied Lots.';

        if (!finalAllotmentPrice || isNaN(finalPriceNum) || finalPriceNum <= 0)
          errs.finalAllotmentPrice = 'Final / Allotted Price must be greater than 0.';
      }
      if (!applicationDate) errs.applicationDate = 'Application Date is required.';
    } else {
      const isCommodityType = type === 'Digital Gold' || type === 'Digital Silver' || type === 'Digital Platinum';
      const isFDType = type === 'Fixed Deposit';
      if (isCommodityType) {
        Object.assign(
          errs,
          validateCommodityModalFields({
            type,
            investmentToEdit,
            quantity,
            weightUnit,
            buyPrice,
            amountPaid: manuallyEnteredInvestedAmount,
            charges: commodityCharges,
            currentPricePerGram,
          })
        );
      } else if (isFDType) {
        const principalNum = parseFloat(fdPrincipalAmount);
        if (!fdPrincipalAmount || isNaN(principalNum) || principalNum <= 0) {
          errs.fdPrincipalAmount = 'Principal Amount must be greater than 0.';
        }
        const rateNum = parseFloat(fdInterestRate);
        if (fdInterestRate && (isNaN(rateNum) || rateNum < 0)) {
          errs.fdInterestRate = 'Interest Rate cannot be negative.';
        }
        const yearsNum = parseInt(fdTenureYears || '0', 10);
        const monthsNum = parseInt(fdTenureMonths || '0', 10);
        const daysNum = parseInt(fdTenureDays || '0', 10);
        if (yearsNum <= 0 && monthsNum <= 0 && daysNum <= 0) {
          errs.fdTenure = 'At least one tenure value must be greater than 0.';
        }
        if (fdMaturityDate && buyDate) {
          const matD = parseYMDDate(fdMaturityDate);
          const startD = parseYMDDate(buyDate);
          if (matD && startD && matD < startD) {
            errs.fdMaturityDate = 'Maturity Date cannot be before the Start/Deposit Date.';
          }
        }
        
        const manualInvestedNum = parseFloat(manuallyEnteredInvestedAmount);
        if (manuallyEnteredInvestedAmount && (isNaN(manualInvestedNum) || manualInvestedNum <= 0)) {
          errs.manuallyEnteredInvestedAmount = 'Total Invested Amount must be greater than 0.';
        }

        const manualCurrentValNum = parseFloat(manuallyEnteredCurrentValue);
        if (manuallyEnteredCurrentValue && (isNaN(manualCurrentValNum) || manualCurrentValNum <= 0)) {
          errs.manuallyEnteredCurrentValue = 'Current Value must be greater than 0.';
        }
      } else {
        if (!quantity || isNaN(qtyNum) || qtyNum <= 0)
          errs.quantity = 'Quantity / Units must be greater than 0.';
        if (!buyPrice || isNaN(priceNum) || priceNum <= 0)
          errs.buyPrice = 'Buy Price / Price per Unit must be greater than 0.';
      }
      if (!buyDate) errs.buyDate = 'Buy Date is required.';
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  // ── Submit ─────────────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);
    const category = TYPE_MAPPING[type] || 'Other';

    const effectiveProvider = broker === 'Other' ? customBroker.trim() : broker;
    const resolvedLogo =
      logoUrl.trim() ||
      resolveCompanyLogo({
        name: name.trim(),
        symbol: symbol.trim() || undefined,
        isin: isin.trim() || undefined,
        exchange: exchange || 'NSE',
        assetType: category,
        provider: effectiveProvider,
        broker,
        customBroker: customBroker.trim() || undefined,
      }).url ||
      undefined;

    if (resolvedLogo) {
      saveCompanyLogo(
        {
          name: name.trim(),
          symbol: symbol.trim() || undefined,
          isin: isin.trim() || undefined,
          exchange: exchange || 'NSE',
          assetType: category,
          provider: effectiveProvider,
        },
        resolvedLogo
      );
    }

    let payload: Omit<Investment, 'id'>;

    if (isIPO) {
      // Derive quantity & buyPrice from IPO fields for backward compat
      const effectiveQuantity =
        allotmentStatus === 'Allotted' && !isNaN(allottedLotsNum) && !isNaN(sharesPerLotNum)
          ? allottedLotsNum * sharesPerLotNum
          : appliedLotsNum * sharesPerLotNum;

      const finalPrice = allotmentStatus === 'Allotted' ? finalPriceNum : priceHighNum;
      const investedAmt = ipoInvestedAmount;

      payload = {
        assetName: name.trim(),
        symbol: symbol.trim() || liveLogoPreview.matchedSymbol || undefined,
        isin: isin.trim() || liveLogoPreview.matchedIsin || undefined,
        exchange: exchange || liveLogoPreview.matchedExchange || 'NSE',
        logoUrl: resolvedLogo,
        category,
        assetType: category,
        broker,
        quantity: effectiveQuantity,
        buyPrice: finalPrice || 0,
        buyDate: applicationDate,
        purchaseDate: applicationDate,
        notes: notes.trim() || undefined,
        owner: 'Me',
        charges: 0,
        isDemo: false,
        customAssetType: undefined,
        customBroker: broker === 'Other' ? customBroker.trim() : undefined,
        investedAmount: investedAmt,
        // New IPO fields
        companyName: name.trim(),
        issuePrice: finalPrice || 0,
        appliedLots: appliedLotsNum,
        sharesPerLot: sharesPerLotNum,
        allottedLots: allotmentStatus === 'Allotted' ? allottedLotsNum : 0,
        allotmentStatus,
        applicationDate,
        listingDate: listingDate || undefined,
        priceLow: priceLowNum,
        priceHigh: priceHighNum,
        appliedAmount: appliedLotsNum * sharesPerLotNum * priceHighNum,
        // Keep legacy fields for service layer compatibility
        ipoLotsApplied: appliedLotsNum,
        ipoQuantityApplied: appliedLotsNum * sharesPerLotNum,
        ipoAllotmentStatus: allotmentStatus === 'Allotted' ? 'Allotted'
          : allotmentStatus === 'Not Allotted' ? 'Not Allotted'
          : 'Applied',
        ipoQuantityAllotted: allotmentStatus === 'Allotted' ? allottedLotsNum * sharesPerLotNum : 0,
        ipoAllotmentPrice: finalPrice || 0,
      } as Omit<Investment, 'id'>;
    } else {
      const isMF = type === 'Mutual Fund';
      const isCommodity = type === 'Digital Gold' || type === 'Digital Silver' || type === 'Digital Platinum';
      const isFD = type === 'Fixed Deposit';
      
      const principalAmountNum = parseFloat(fdPrincipalAmount);
      const interestRateNum = parseFloat(fdInterestRate);
      const tenureYearsNum = parseInt(fdTenureYears || '0', 10);
      const tenureMonthsNum = parseInt(fdTenureMonths || '0', 10);
      const tenureDaysNum = parseInt(fdTenureDays || '0', 10);
      const maturityAmountNum = fdMaturityAmount ? parseFloat(fdMaturityAmount) : undefined;
      const commodityPayload = isCommodity
        ? buildPreciousMetalPayloadFields({
            isEditingGoldOrSilver: Boolean(investmentToEdit) && isDigitalGoldOrSilverType(type),
            investmentToEdit,
            quantityNum: qtyNum,
            priceNum,
            weightUnit,
            currentPricePerGram,
            manuallyEnteredInvestedAmount,
            manuallyEnteredCurrentValue,
            commodityReference,
          })
        : null;

      payload = {
        assetName: name.trim(),
        symbol: symbol.trim() || liveLogoPreview.matchedSymbol || undefined,
        isin: isin.trim() || liveLogoPreview.matchedIsin || undefined,
        exchange: exchange || liveLogoPreview.matchedExchange || 'NSE',
        logoUrl: resolvedLogo,
        category,
        assetType: category,
        broker,
        quantity: isFD ? 1 : (commodityPayload ? commodityPayload.weightInGrams : qtyNum),
        buyPrice: isFD ? principalAmountNum : (commodityPayload ? commodityPayload.buyPrice : priceNum),
        buyDate,
        purchaseDate: buyDate,
        notes: notes.trim() || undefined,
        owner: 'Me',
        charges: isCommodity ? Math.max(0, parseFloat(commodityCharges) || 0) : 0,
        isDemo: false,
        customAssetType: type === 'Other' ? customType.trim() : undefined,
        customBroker: broker === 'Other' ? customBroker.trim() : undefined,
        ...(isMF ? { units: qtyNum, nav: priceNum, investedAmount: parseFloat(mfInvestmentAmount) || standardInvestedAmount } : {}),
        ...(commodityPayload ? commodityPayload.commodityFields : {}),
        ...(isFD ? {
          investedAmount: principalAmountNum,
          interestRate: isNaN(interestRateNum) ? undefined : interestRateNum,
          tenureYears: tenureYearsNum,
          tenureMonths: tenureMonthsNum,
          tenureDays: tenureDaysNum,
          maturityAmount: maturityAmountNum,
          maturityDate: fdMaturityDate || undefined,
          compoundingFrequency: fdCompoundingFrequency,
        } : {})
      } as Omit<Investment, 'id'>;
    }

    try {
      if (investmentToEdit) {
        updateInvestment({
          ...investmentToEdit,
          ...payload,
          updatedAt: new Date().toISOString()
        });
      } else {
        addInvestment(payload);
      }
      onClose();
    } catch (err) {
      console.error(err);
      setErrors({ submit: 'Failed to save investment. Please try again.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Allotment status badge color ───────────────────────────────────
  const statusColor: Record<AllotmentStatusType, string> = {
    'Applied': 'text-amber-700 bg-amber-50 border-amber-300 dark:text-amber-400 dark:bg-amber-500/10 dark:border-amber-500/20',
    'Allotted': 'text-emerald-700 bg-emerald-50 border-emerald-300 dark:text-emerald-400 dark:bg-emerald-500/10 dark:border-emerald-500/20',
    'Not Allotted': 'text-red-700 bg-red-50 border-red-300 dark:text-red-400 dark:bg-red-500/10 dark:border-red-500/20',
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/40 dark:bg-black/60 backdrop-blur-sm overflow-hidden font-semibold animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={investmentToEdit ? 'Edit Investment Details' : 'Record New Investment'}
    >
      <div className="relative w-full sm:max-w-xl h-[100dvh] sm:h-auto sm:max-h-[90dvh] bg-white dark:bg-[#0d0f17] border border-slate-200 dark:border-slate-800 rounded-none sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-modal-enter">

        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-150 dark:border-slate-800 shrink-0">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {investmentToEdit ? 'Edit Investment Details' : 'Record New Investment'}
            </h3>
            {isIPO && (
              <p className="text-xs text-indigo-500 dark:text-indigo-400 mt-0.5 font-semibold">
                📋 IPO Application Form
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-xl text-slate-500 dark:text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form */}
        <form ref={formRef} onSubmit={handleSubmit} className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5 text-sm">
          {errors.submit && (
            <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-500 text-xs font-semibold">
              {errors.submit}
            </div>
          )}

          {/* ── Investment Name / IPO / Company Name ── */}
          <div className="relative">
            <div className="flex items-center justify-between mb-2 gap-2">
              <label className="block text-xs font-bold text-slate-405 dark:text-slate-555 uppercase tracking-wider">
                {isIPO ? '📋 IPO / Company Name *' : type === 'Fixed Deposit' ? 'Investment / FD Name *' : type === 'Other' ? 'Asset Description / Details *' : 'Investment Name *'}
              </label>
              <div className="flex items-center gap-2 text-[10px] text-slate-400 font-medium">
                <span>
                  {liveLogoPreview.url
                    ? `Matched ${liveLogoPreview.matchedSymbol || liveLogoPreview.matchedName || 'brand'} logo`
                    : 'Initials fallback'}
                </span>
                {(name.trim() || symbol.trim() || isin.trim()) && (
                  <button
                    type="button"
                    onClick={() => void handleRefreshLogo()}
                    disabled={isRefreshingLogo}
                    title="Refresh company logo"
                    className="p-1 rounded-md border border-slate-200 dark:border-slate-700 hover:border-emerald-500/50 text-slate-500 dark:text-slate-300 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${isRefreshingLogo ? 'animate-spin text-emerald-400' : ''}`} />
                  </button>
                )}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <AssetLogo
                name={name}
                symbol={symbol}
                isin={isin}
                exchange={exchange}
                assetType={type}
                provider={broker === 'Other' ? customBroker : broker}
                broker={broker}
                customBroker={customBroker}
                logoUrl={logoUrl}
                size={44}
              />
              <div className="flex-1 relative">
                <input
                  type="text"
                  value={name}
                  onFocus={() => setShowSuggestions(true)}
                  onBlur={() => setTimeout(() => setShowSuggestions(false), 160)}
                  onChange={(e) => {
                    setName(e.target.value);
                    setShowSuggestions(true);
                  }}
                  placeholder={isIPO ? 'e.g. ABC Technologies Ltd. IPO' : PLACEHOLDERS[type] || 'e.g. HCL Technologies, Infosys, Reliance Industries'}
                  className={inputClass(errors.name)}
                />

                {/* Autocomplete Suggestions with Real Company Logos */}
                {showSuggestions && companySuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-xl border border-slate-200 dark:border-slate-700/90 bg-white dark:bg-[#121622] shadow-xl overflow-hidden max-h-60 overflow-y-auto">
                    {companySuggestions.map((item) => (
                      <button
                        key={`${item.name}-${item.symbol || ''}-${item.exchange || ''}`}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleSelectSuggestion(item);
                        }}
                        className="w-full px-3 py-2 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors text-left cursor-pointer border-b last:border-b-0 border-slate-100 dark:border-slate-800/60"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <AssetLogo
                            name={item.name}
                            symbol={item.symbol}
                            isin={item.isin}
                            exchange={item.exchange}
                            assetType={item.assetType || type}
                            size="md"
                          />
                          <div className="min-w-0">
                            <span className="block text-xs font-bold text-slate-900 dark:text-white truncate">
                              {item.name}
                            </span>
                            <span className="block text-[10px] text-slate-500 dark:text-slate-400 font-mono truncate">
                              {[item.symbol, item.exchange, item.isin].filter(Boolean).join(' · ') || item.domain}
                            </span>
                          </div>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
                          Select
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            {errors.name && <p className="text-red-500 text-xs mt-1 font-semibold">{errors.name}</p>}

            {/* Optional Symbol & ISIN Details */}
            {(type === 'Stock' || type === 'ETF' || type === 'Mutual Fund' || type === 'Crypto' || type === 'IPO') && (
              <div className="mt-3 grid grid-cols-2 gap-3 p-3 bg-slate-50/60 dark:bg-slate-900/30 border border-slate-150 dark:border-slate-800 rounded-xl text-xs">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-400 uppercase mb-1">Ticker / Symbol (Optional)</label>
                  <input
                    type="text"
                    value={symbol}
                    onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                    placeholder="e.g. RELIANCE / TATAGOLD"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d0f17] px-2.5 py-1.5 text-xs text-slate-900 dark:text-white uppercase outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-400 uppercase mb-1">ISIN Code (Optional)</label>
                  <input
                    type="text"
                    value={isin}
                    onChange={(e) => setIsin(e.target.value.toUpperCase())}
                    placeholder="e.g. INE002A01018"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d0f17] px-2.5 py-1.5 text-xs text-slate-900 dark:text-white uppercase outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            )}
          </div>

          {/* ── Type & Broker ── */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-400 dark:text-slate-500 mb-2 uppercase tracking-wider">
                Investment Type *
              </label>
              <select
                value={type}
                onChange={(e) => handleTypeChange(e.target.value)}
                className="block w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent py-2.5 px-3.5 text-sm font-semibold outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 text-slate-900 dark:text-white transition-all dark:bg-[#0d0f17]"
              >
                {VALID_TYPES.map(t => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-400 dark:text-slate-550 mb-2 uppercase tracking-wider">
                {type === 'Fixed Deposit' ? 'Platform / Bank *' : 'Platform / Broker *'}
              </label>
              <select
                value={broker}
                onChange={(e) => handleBrokerChange(e.target.value as BrokerType)}
                className="block w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent py-2.5 px-3.5 text-sm font-semibold outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 text-slate-900 dark:text-white transition-all dark:bg-[#0d0f17]"
              >
                {VALID_BROKERS.map(b => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Custom type - named Investment Name for type === 'Other' */}
          {type === 'Other' && (
            <div className="animate-slide-in">
              <label className="block text-xs font-bold text-slate-400 dark:text-slate-550 mb-2 uppercase tracking-wider">
                Investment Name *
              </label>
              <input
                type="text"
                value={customType}
                onChange={(e) => setCustomType(e.target.value)}
                placeholder="e.g. Real Estate, Artwork, Collectible, Other Asset"
                className={inputClass(errors.customType)}
              />
              {errors.customType && <p className="text-red-500 text-xs mt-1 font-semibold">{errors.customType}</p>}
            </div>
          )}

          {/* Custom broker */}
          {broker === 'Other' && (
            <div className="animate-slide-in">
              <label className="block text-xs font-bold text-slate-400 dark:text-slate-500 mb-2 uppercase tracking-wider">
                Specify Platform *
              </label>
              <input
                type="text"
                value={customBroker}
                onChange={(e) => setCustomBroker(e.target.value)}
                placeholder="e.g. Paytm, Kuvera, Local Bank"
                className={inputClass(errors.customBroker)}
              />
              {errors.customBroker && <p className="text-red-500 text-xs mt-1 font-semibold">{errors.customBroker}</p>}
            </div>
          )}

          {/* ── IPO-SPECIFIC SECTION ────────────────────────────────────────── */}
          {isIPO && (
            <div className="animate-slide-in space-y-5 rounded-2xl border border-indigo-500/20 bg-indigo-500/[0.03] p-4">
              <p className="text-xs font-bold text-indigo-500 dark:text-indigo-400 uppercase tracking-wider">
                IPO Details
              </p>

              {/* Price Band (Lower Price, Upper Price) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-400 dark:text-slate-550 mb-2 uppercase tracking-wider">
                    💰 Lower Price *
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    value={priceLow}
                    onChange={(e) => setPriceLow(e.target.value)}
                    placeholder="280"
                    className={inputClass(errors.priceLow)}
                  />
                  {errors.priceLow && <p className="text-red-500 text-xs mt-1 font-semibold">{errors.priceLow}</p>}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-400 dark:text-slate-550 mb-2 uppercase tracking-wider">
                    💰 Upper Price *
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    value={priceHigh}
                    onChange={(e) => setPriceHigh(e.target.value)}
                    placeholder="300"
                    className={inputClass(errors.priceHigh)}
                  />
                  {errors.priceHigh && <p className="text-red-500 text-xs mt-1 font-semibold">{errors.priceHigh}</p>}
                </div>
              </div>

              {/* Lots & Shares per lot */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-400 dark:text-slate-550 mb-2 uppercase tracking-wider">
                    📦 Applied Lots *
                  </label>
                  <div className="flex items-center">
                    <Stepper
                      value={parseInt(appliedLots, 10) || 1}
                      min={1}
                      ariaLabelMinus="Decrease applied lots"
                      ariaLabelPlus="Increase applied lots"
                      onChange={(val) => {
                        setAppliedLots(val.toString());
                        setErrors((prev) => ({ ...prev, appliedLots: '' }));
                      }}
                    />
                  </div>
                  {errors.appliedLots && <p className="text-red-500 text-xs mt-1 font-semibold">{errors.appliedLots}</p>}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-400 dark:text-slate-550 mb-2 uppercase tracking-wider">
                    🔢 Shares / Lot *
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    step="1"
                    min="1"
                    value={sharesPerLot}
                    onChange={(e) => setSharesPerLot(e.target.value)}
                    placeholder="50"
                    className={inputClass(errors.sharesPerLot)}
                  />
                  {errors.sharesPerLot && <p className="text-red-500 text-xs mt-1 font-semibold">{errors.sharesPerLot}</p>}
                </div>
              </div>

              {/* Applied Amount display */}
              {ipoAppliedAmount > 0 && (
                <div className="flex items-center justify-between bg-amber-500/5 border border-amber-500/15 rounded-xl px-4 py-3 text-xs">
                  <span className="text-slate-500 dark:text-slate-400 font-semibold">
                    Applied Amount ({appliedLots} lot{appliedLotsNum !== 1 ? 's' : ''} × {sharesPerLot} × ₹{priceHigh})
                  </span>
                  <span className="text-amber-600 dark:text-amber-400 font-extrabold text-sm">
                    {formatCurrency(ipoAppliedAmount)}
                  </span>
                </div>
              )}

              {/* Allotment Status */}
              <div>
                <label className="block text-xs font-bold text-slate-400 dark:text-slate-550 mb-2 uppercase tracking-wider">
                  📌 Allotment Status *
                </label>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  {ALLOTMENT_STATUSES.map(status => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setAllotmentStatus(status)}
                      className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold transition-all cursor-pointer ${
                        allotmentStatus === status
                          ? statusColor[status] + ' ring-2 ring-offset-1 ring-offset-transparent ring-current shadow-sm'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>
              </div>

              {/* Allotted Details – only when status = Allotted */}
              {allotmentStatus === 'Allotted' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-slide-in">
                  <div>
                    <label className="block text-xs font-bold text-slate-400 dark:text-slate-550 mb-2 uppercase tracking-wider">
                      🎟️ Allotted Lots *
                    </label>
                    <div className="flex items-center">
                      <Stepper
                        value={parseInt(allottedLots, 10) || 0}
                        min={0}
                        ariaLabelMinus="Decrease allotted lots"
                        ariaLabelPlus="Increase allotted lots"
                        onChange={(val) => {
                          setAllottedLots(val.toString());
                          setErrors((prev) => ({ ...prev, allottedLots: '' }));
                        }}
                      />
                    </div>
                    {errors.allottedLots && <p className="text-red-500 text-xs mt-1 font-semibold">{errors.allottedLots}</p>}
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-400 dark:text-slate-550 mb-2 uppercase tracking-wider">
                      💰 Final / Allotted Price Per Share *
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      value={finalAllotmentPrice}
                      onChange={(e) => setFinalAllotmentPrice(e.target.value)}
                      placeholder="e.g. ₹300"
                      className={inputClass(errors.finalAllotmentPrice)}
                    />
                    {errors.finalAllotmentPrice && <p className="text-red-500 text-xs mt-1 font-semibold">{errors.finalAllotmentPrice}</p>}
                  </div>
                </div>
              )}

              {/* Status info banners */}
              {allotmentStatus === 'Applied' && (
                <div className="rounded-xl bg-amber-500/5 border border-amber-500/15 px-4 py-3 text-xs text-amber-700 dark:text-amber-300 font-semibold">
                  ⏳ Applied – this IPO will not be counted in invested capital until allotted.
                </div>
              )}
              {allotmentStatus === 'Not Allotted' && (
                <div className="rounded-xl bg-red-500/5 border border-red-500/15 px-4 py-3 text-xs text-red-600 dark:text-red-400 font-semibold">
                  ❌ Not Allotted – no capital will be counted. Record kept for history.
                </div>
              )}

              {/* Invested Amount (read-only) */}
              <div className="bg-indigo-500/[0.04] border border-indigo-500/15 rounded-2xl p-4 flex justify-between items-center">
                <div>
                  <span className="text-slate-400 dark:text-slate-500 block text-[10px] uppercase tracking-wider mb-0.5">
                    Total Invested Amount
                  </span>
                  {allotmentStatus === 'Applied' && ipoAppliedAmount > 0 ? (
                    <span className="text-slate-500 text-xs font-medium">
                      ₹0 (Pending allotment: {formatCurrency(ipoAppliedAmount)})
                    </span>
                  ) : allotmentStatus === 'Allotted' && ipoInvestedAmount > 0 ? (
                    <span className="text-slate-500 text-xs font-medium">
                      {allottedLots} lot{allottedLotsNum !== 1 ? 's' : ''} × {sharesPerLot} shares × ₹{finalAllotmentPrice}
                    </span>
                  ) : (
                    <span className="text-slate-400 text-xs font-medium italic">Not counted until allotted</span>
                  )}
                </div>
                <span className={`text-lg font-extrabold ${ipoInvestedAmount > 0 ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 dark:text-slate-600'}`}>
                  {ipoInvestedAmount > 0 ? formatCurrency(ipoInvestedAmount) : '₹0'}
                </span>
              </div>
            </div>
          )}

          {/* ═══════════════════════════════════════════════════════════
              STANDARD FIELDS (non-IPO)
          ═══════════════════════════════════════════════════════════ */}
          {!isIPO && (
            <>
              {type === 'Mutual Fund' ? (
                // Mutual Fund specific inputs
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-400 dark:text-slate-500 mb-2 uppercase tracking-wider">
                        Investment Amount (₹) *
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        value={mfInvestmentAmount}
                        onChange={(e) => handleMfAmountChange(e.target.value)}
                        placeholder="0.00"
                        className={inputClass(errors.quantity || errors.buyPrice)}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-400 dark:text-slate-500 mb-2 uppercase tracking-wider">
                        NAV (₹ per unit) *
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        value={mfNav}
                        onChange={(e) => handleMfNavChange(e.target.value)}
                        placeholder="0.00"
                        className={inputClass(errors.buyPrice)}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-400 dark:text-slate-500 mb-2 uppercase tracking-wider">
                        Units *
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        value={mfUnits}
                        onChange={(e) => handleMfUnitsChange(e.target.value)}
                        placeholder="0.0000"
                        className={inputClass(errors.quantity)}
                      />
                    </div>
                  </div>
                  {(errors.quantity || errors.buyPrice) && (
                    <p className="text-red-500 text-xs mt-1 font-semibold">
                      {errors.quantity || errors.buyPrice}
                    </p>
                  )}
                </div>
              ) : type === 'Digital Gold' || type === 'Digital Silver' || type === 'Digital Platinum' ? (() => {
                const enteredGrams = convertWeightToGrams(parseFloat(quantity), weightUnit);
                const parsedRate = parseFloat(buyPrice);
                const parsedManualAmt = parseFloat(manuallyEnteredInvestedAmount);
                const parsedCharges = Math.max(0, parseFloat(commodityCharges) || 0);
                const hasManualAmt =
                  manuallyEnteredInvestedAmount.trim() !== '' &&
                  !isNaN(parsedManualAmt) &&
                  isFinite(parsedManualAmt) &&
                  parsedManualAmt > 0;
                const hasRate = !isNaN(parsedRate) && isFinite(parsedRate) && parsedRate > 0;
                const assetAcquisitionCost = hasManualAmt
                  ? parsedManualAmt
                  : hasRate && enteredGrams > 0
                    ? Math.round(enteredGrams * parsedRate * 100) / 100
                    : 0;
                const derivedRatePerGram =
                  !hasRate && hasManualAmt && enteredGrams > 0
                    ? Math.round((parsedManualAmt / enteredGrams) * 100) / 100
                    : null;
                const totalCashPaid = assetAcquisitionCost + parsedCharges;

                return (
                // Commodity fields
                <div className="space-y-5">
                  {/* Row 1: Weight (g / mg) & Optional Purchase Price per Gram */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-405 dark:text-slate-500 mb-2 uppercase tracking-wider">
                        Weight ({weightUnit}) *
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          min="0"
                          value={quantity}
                          onChange={(e) => {
                            const val = e.target.value;
                            setQuantity(val);
                            const grams = convertWeightToGrams(parseFloat(val), weightUnit);
                            const p = parseFloat(buyPrice);
                            if (grams > 0 && !isNaN(p) && p > 0) {
                              setManuallyEnteredInvestedAmount((grams * p).toFixed(2));
                            }
                          }}
                          placeholder={weightUnit === 'mg' ? "e.g. 500" : "e.g. 1.5"}
                          className={`flex-1 ${inputClass(errors.quantity)}`}
                        />
                        <select
                          aria-label="Weight unit"
                          value={weightUnit}
                          onChange={(e) => {
                            const nextUnit = e.target.value as CommodityWeightUnit;
                            setWeightUnit(nextUnit);
                            const grams = convertWeightToGrams(parseFloat(quantity), nextUnit);
                            const p = parseFloat(buyPrice);
                            if (grams > 0 && !isNaN(p) && p > 0) {
                              setManuallyEnteredInvestedAmount((grams * p).toFixed(2));
                            }
                          }}
                          className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent py-2.5 px-3.5 text-sm outline-none focus:border-indigo-500 text-slate-900 dark:text-white dark:bg-[#0d0f17] font-semibold cursor-pointer"
                        >
                          <option value="g" className="dark:bg-[#0d0f17]">g</option>
                          <option value="mg" className="dark:bg-[#0d0f17]">mg</option>
                        </select>
                      </div>
                      {enteredGrams > 0 && weightUnit === 'mg' && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-medium">
                          Stored as {enteredGrams.toLocaleString('en-IN', { maximumFractionDigits: 6 })} g
                        </p>
                      )}
                      {errors.quantity && <p className="text-red-500 text-xs mt-1 font-semibold">{errors.quantity}</p>}
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-405 dark:text-slate-550 mb-2 uppercase tracking-wider">
                        Purchase Price per Gram (₹) (Optional)
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="0"
                        value={buyPrice}
                        onChange={(e) => {
                          const val = e.target.value;
                          setBuyPrice(val);
                          const grams = convertWeightToGrams(parseFloat(quantity), weightUnit);
                          const p = parseFloat(val);
                          if (grams > 0 && !isNaN(p) && p > 0) {
                            setManuallyEnteredInvestedAmount((grams * p).toFixed(2));
                          }
                        }}
                        placeholder="e.g. 7500"
                        className={inputClass(errors.buyPrice)}
                      />
                      {derivedRatePerGram !== null && (
                        <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 font-semibold">
                          Auto rate: {formatCurrency(derivedRatePerGram)} / g
                        </p>
                      )}
                      {errors.buyPrice && <p className="text-red-500 text-xs mt-1 font-semibold">{errors.buyPrice}</p>}
                    </div>
                  </div>

                  {/* Row 2: Amount Paid & Applicable Charges */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-405 dark:text-slate-550 mb-2 uppercase tracking-wider">
                        Amount Paid (₹) (Optional)
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="0"
                        value={manuallyEnteredInvestedAmount}
                        onChange={(e) => setManuallyEnteredInvestedAmount(e.target.value)}
                        placeholder="Excludes charges (e.g. 3750)"
                        className={inputClass(errors.manuallyEnteredInvestedAmount)}
                      />
                      {errors.manuallyEnteredInvestedAmount && <p className="text-red-500 text-xs mt-1 font-semibold">{errors.manuallyEnteredInvestedAmount}</p>}
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-405 dark:text-slate-555 mb-2 uppercase tracking-wider">
                        Charges / GST (₹) (Optional)
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min="0"
                        value={commodityCharges}
                        onChange={(e) => setCommodityCharges(e.target.value)}
                        placeholder="e.g. 0"
                        className={inputClass(errors.commodityCharges)}
                      />
                      {errors.commodityCharges && <p className="text-red-500 text-xs mt-1 font-semibold">{errors.commodityCharges}</p>}
                    </div>
                  </div>

                  {/* Acquisition Cost vs Total Cash Paid Summary */}
                  {(assetAcquisitionCost > 0 || parsedCharges > 0) && (
                    <div className="rounded-xl bg-slate-50/80 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 px-4 py-3 text-xs space-y-1.5">
                      <div className="flex items-center justify-between text-slate-600 dark:text-slate-400 font-medium">
                        <span>Asset Acquisition Cost (ex-charges)</span>
                        <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                          {formatCurrency(assetAcquisitionCost)}
                        </span>
                      </div>
                      {parsedCharges > 0 && (
                        <div className="flex items-center justify-between text-slate-600 dark:text-slate-400 font-medium">
                          <span>Charges / GST</span>
                          <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                            {formatCurrency(parsedCharges)}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/80 dark:border-slate-800 font-bold">
                        <span className="text-slate-700 dark:text-slate-200">Total Cash Paid</span>
                        <span className="text-emerald-600 dark:text-emerald-400 text-sm tabular-nums">
                          {formatCurrency(totalCashPaid)}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Row 3: Transaction Reference */}
                  <div>
                    <label className="block text-xs font-bold text-slate-405 dark:text-slate-555 mb-2 uppercase tracking-wider">
                      Transaction Reference (Optional)
                    </label>
                    <input
                      type="text"
                      value={commodityReference}
                      onChange={(e) => setCommodityReference(e.target.value)}
                      placeholder="e.g. UTR / PhonePe Gold Order ID"
                      className={inputClass()}
                    />
                  </div>

                  {(type === 'Digital Gold' || type === 'Digital Silver') && (
                    <div className={`rounded-xl px-4 py-3 text-xs font-semibold leading-relaxed border ${
                      type === 'Digital Gold'
                        ? 'bg-amber-500/10 border-amber-500/25 text-amber-700 dark:text-amber-300'
                        : 'bg-slate-500/10 border-slate-400/30 text-slate-700 dark:text-slate-300'
                    }`}>
                      ✨ {type} stores all weights in grams (g), supports mg or g entry, and tracks weighted average purchase cost across buys &amp; sales.
                    </div>
                  )}
                </div>
                );
              })() : type === 'Fixed Deposit' ? (
                // Fixed Deposit specific inputs
                <div className="space-y-5">
                  {/* Row 1: Principal Amount & Interest Rate */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-405 dark:text-slate-550 mb-2 uppercase tracking-wider">
                        Principal Amount (₹) *
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        value={fdPrincipalAmount}
                        onChange={(e) => setFdPrincipalAmount(e.target.value)}
                        placeholder="e.g. 50000"
                        className={inputClass(errors.fdPrincipalAmount)}
                      />
                      {errors.fdPrincipalAmount && <p className="text-red-500 text-xs mt-1 font-semibold">{errors.fdPrincipalAmount}</p>}
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-405 dark:text-slate-550 mb-2 uppercase tracking-wider">
                        Interest Rate (% p.a.)
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        value={fdInterestRate}
                        onChange={(e) => setFdInterestRate(e.target.value)}
                        placeholder="e.g. 7.10"
                        className={inputClass(errors.fdInterestRate)}
                      />
                      {errors.fdInterestRate && <p className="text-red-500 text-xs mt-1 font-semibold">{errors.fdInterestRate}</p>}
                    </div>
                  </div>

                  {/* Row 2: Tenure (Years, Months, Days) */}
                  <div>
                    <label className="block text-xs font-bold text-slate-405 dark:text-slate-550 mb-2 uppercase tracking-wider">
                      Tenure *
                    </label>
                    <div className="grid grid-cols-3 gap-3">
                      <div>
                        <input
                          type="number"
                          inputMode="numeric"
                          min="0"
                          value={fdTenureYears}
                          onChange={(e) => setFdTenureYears(e.target.value)}
                          placeholder="Years"
                          className={inputClass(errors.fdTenure)}
                        />
                        <span className="block text-[9px] font-bold text-slate-400 mt-1 uppercase text-center">Years</span>
                      </div>
                      <div>
                        <input
                          type="number"
                          inputMode="numeric"
                          min="0"
                          value={fdTenureMonths}
                          onChange={(e) => setFdTenureMonths(e.target.value)}
                          placeholder="Months"
                          className={inputClass(errors.fdTenure)}
                        />
                        <span className="block text-[9px] font-bold text-slate-400 mt-1 uppercase text-center">Months</span>
                      </div>
                      <div>
                        <input
                          type="number"
                          inputMode="numeric"
                          min="0"
                          value={fdTenureDays}
                          onChange={(e) => setFdTenureDays(e.target.value)}
                          placeholder="Days"
                          className={inputClass(errors.fdTenure)}
                        />
                        <span className="block text-[9px] font-bold text-slate-400 mt-1 uppercase text-center">Days</span>
                      </div>
                    </div>
                    {errors.fdTenure && <p className="text-red-500 text-xs mt-1 font-semibold">{errors.fdTenure}</p>}
                  </div>

                  {/* Row 3: Maturity Amount & Maturity Date */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-405 dark:text-slate-550 mb-2 uppercase tracking-wider">
                        Maturity Amount (₹) (Optional)
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        value={fdMaturityAmount}
                        onChange={(e) => setFdMaturityAmount(e.target.value)}
                        placeholder="e.g. 55500"
                        className={inputClass()}
                      />
                    </div>

                    <div>
                      <DatePickerField
                        label="Maturity Date"
                        value={fdMaturityDate}
                        onChange={setFdMaturityDate}
                        error={errors.fdMaturityDate}
                      />
                    </div>
                  </div>

                  {/* Compounding Frequency dropdown */}
                  <div>
                    <label className="block text-xs font-bold text-slate-405 dark:text-slate-550 mb-2 uppercase tracking-wider">
                      Compounding Frequency
                    </label>
                    <select
                      value={fdCompoundingFrequency}
                      onChange={(e) => setFdCompoundingFrequency(e.target.value as any)}
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent py-2.5 px-3.5 text-sm outline-none focus:border-indigo-500 text-slate-900 dark:text-white dark:bg-[#0d0f17] font-semibold"
                    >
                      <option value="Monthly" className="dark:bg-[#0d0f17]">Monthly</option>
                      <option value="Quarterly" className="dark:bg-[#0d0f17]">Quarterly</option>
                      <option value="Half-Yearly" className="dark:bg-[#0d0f17]">Half-Yearly</option>
                      <option value="Yearly" className="dark:bg-[#0d0f17]">Yearly</option>
                    </select>
                  </div>
                </div>
              ) : (
                // Standard fields
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-405 dark:text-slate-555 mb-2 uppercase tracking-wider">
                        {type === 'Stock' ? 'Shares *' : type === 'ETF' ? 'Units *' : 'Quantity / Units *'}
                      </label>
                      <div className="flex items-center">
                        <Stepper
                          value={parseInt(quantity, 10) || 1}
                          min={1}
                          ariaLabelMinus={`Decrease ${type === 'Stock' ? 'shares' : 'quantity'}`}
                          ariaLabelPlus={`Increase ${type === 'Stock' ? 'shares' : 'quantity'}`}
                          onChange={(val) => {
                            setQuantity(val.toString());
                            setErrors((prev) => ({ ...prev, quantity: '' }));
                          }}
                        />
                      </div>
                      {errors.quantity && <p className="text-red-500 text-xs mt-1 font-semibold">{errors.quantity}</p>}
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-405 dark:text-slate-555 mb-2 uppercase tracking-wider">
                        Buy Price / Price per Unit *
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        value={buyPrice}
                        onChange={(e) => setBuyPrice(e.target.value)}
                        placeholder="0.00"
                        className={inputClass(errors.buyPrice)}
                      />
                      {errors.buyPrice && <p className="text-red-500 text-xs mt-1 font-semibold">{errors.buyPrice}</p>}
                    </div>
                  </div>

                  {/* Invested Amount Card */}
                  <div className="bg-indigo-500/[0.02] dark:bg-indigo-500/[0.04] border border-indigo-500/10 rounded-2xl p-4 flex justify-between items-center text-xs font-bold shadow-sm">
                    <div>
                      <span className="text-slate-400 dark:text-slate-555 block text-[9px] uppercase tracking-wider mb-0.5">Calculated Principal</span>
                      {type === 'Mutual Fund' ? (
                        <span className="text-slate-400 font-medium">{mfUnits || '0'} units × ₹{mfNav || '0.00'} NAV</span>
                      ) : (
                        <span className="text-slate-400 font-medium">{quantity || '0'} × {buyPrice || '0.00'}</span>
                      )}
                    </div>
                    <span className="text-lg font-extrabold text-indigo-600 dark:text-indigo-400">
                      {formatCurrency(standardInvestedAmount)}
                    </span>
                  </div>
                </>
              )}
            </>
          )}

          {/* ── Date fields ── */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <DatePickerField
                label={isIPO ? '📅 Application Date' : type === 'Fixed Deposit' ? 'Start / Deposit Date' : 'Buy Date'}
                required
                value={isIPO ? applicationDate : buyDate}
                onChange={(val) => isIPO ? setApplicationDate(val) : setBuyDate(val)}
                error={isIPO ? errors.applicationDate : errors.buyDate}
              />
            </div>

            {isIPO ? (
              <div>
                <DatePickerField
                  label="🗓️ Listing Date (Optional)"
                  value={listingDate}
                  onChange={setListingDate}
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-bold text-slate-400 dark:text-slate-500 mb-2 uppercase tracking-wider">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Long term hold"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent py-2.5 px-3.5 text-sm outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 text-slate-900 dark:text-white transition-all"
                />
              </div>
            )}
          </div>

          {/* Notes (IPO) */}
          {isIPO && (
            <div>
              <label className="block text-xs font-bold text-slate-400 dark:text-slate-500 mb-2 uppercase tracking-wider">
                Notes (Optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional IPO application notes"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent py-2.5 px-3.5 text-sm outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 text-slate-900 dark:text-white transition-all"
              />
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 pt-6 border-t border-slate-150 dark:border-slate-800 pb-[env(safe-area-inset-bottom)]">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0d0f17] text-slate-700 dark:text-slate-350 font-bold text-sm hover:bg-indigo-50/40 hover:border-indigo-500/20 dark:hover:bg-slate-800 transition-all cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-sm hover:shadow active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? 'Saving...' : investmentToEdit ? 'Save Changes' : isIPO ? 'Submit IPO Application' : 'Record Investment'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
