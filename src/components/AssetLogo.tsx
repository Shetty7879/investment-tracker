import React, { useState, useEffect, useMemo } from 'react';
import {
  TrendingUp,
  Layers,
  Landmark,
  Sparkles,
  Coins,
  Building2,
  Award,
  Briefcase,
} from 'lucide-react';
import {
  resolveCompanyLogo,
  saveCompanyLogo,
  getCompanyInitials,
} from '../services/companyLogoService';
import { normalizeAssetTypeKey, type ResolveLogoParams } from '../utils/logoResolver';
import {
  getCachedLogo,
  isLogoFailed,
  markLogoFailed,
  removeCachedLogo,
} from '../utils/logoCache';

export interface AssetObject {
  id?: string;
  name?: string;
  assetName?: string;
  symbol?: string;
  isin?: string;
  exchange?: string;
  assetType?: string;
  category?: string;
  provider?: string;
  broker?: string;
  customBroker?: string;
  logoUrl?: string;
  logo_url?: string;
}

export interface AssetLogoProps extends ResolveLogoParams {
  asset?: AssetObject;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | number;
  className?: string;
  shape?: 'circle' | 'rounded' | 'square';
  showCategoryIcon?: boolean;
}

export const AssetLogo: React.FC<AssetLogoProps> = ({
  asset,
  name,
  assetName,
  symbol,
  isin,
  exchange,
  assetType,
  category,
  provider,
  broker,
  customBroker,
  logoUrl,
  logo_url,
  size = 'md',
  className = '',
  shape = 'rounded',
  showCategoryIcon = false,
}) => {
  const displayName =
    asset?.assetName || asset?.name || name || assetName || symbol || asset?.symbol || 'Asset';
  const effectiveSymbol = asset?.symbol || symbol;
  const effectiveIsin = asset?.isin || isin;
  const effectiveExchange = asset?.exchange || exchange;
  const effectiveBroker = asset?.broker || broker;
  const effectiveCustomBroker = asset?.customBroker || customBroker;
  const effectiveProvider =
    effectiveBroker === 'Other' && effectiveCustomBroker
      ? effectiveCustomBroker
      : asset?.provider || provider || effectiveCustomBroker || effectiveBroker;
  const rawCategory = asset?.assetType || asset?.category || assetType || category;
  const effectiveCategory = normalizeAssetTypeKey(rawCategory);
  const effectiveLogoUrl = asset?.logoUrl || asset?.logo_url || logoUrl || logo_url;
  const initialsTargetName =
    (effectiveCategory === 'Digital Gold' || effectiveCategory === 'Digital Silver') &&
    effectiveProvider &&
    effectiveProvider.toLowerCase() !== 'other' &&
    displayName.toLowerCase().startsWith('digital ')
      ? effectiveProvider
      : displayName;
  const initials = getCompanyInitials(initialsTargetName, effectiveSymbol);

  const resolution = useMemo(
    () =>
      resolveCompanyLogo({
        name: displayName,
        symbol: effectiveSymbol,
        isin: effectiveIsin,
        exchange: effectiveExchange,
        assetType: effectiveCategory,
        provider: effectiveProvider,
        broker: effectiveBroker,
        customBroker: effectiveCustomBroker,
        logoUrl: effectiveLogoUrl,
      }),
    [
      displayName,
      effectiveSymbol,
      effectiveIsin,
      effectiveExchange,
      effectiveCategory,
      effectiveProvider,
      effectiveBroker,
      effectiveCustomBroker,
      effectiveLogoUrl,
    ]
  );

  const [candidates, setCandidates] = useState<string[]>(resolution.candidateUrls);
  const [candidateIndex, setCandidateIndex] = useState<number>(0);
  const [hasError, setHasError] = useState<boolean>(resolution.candidateUrls.length === 0);

  // Sync candidate list cleanly when asset identity changes
  useEffect(() => {
    const filtered = resolution.candidateUrls.filter((u) => !isLogoFailed(u));
    setCandidates(filtered);
    setCandidateIndex(0);
    setHasError(filtered.length === 0);
  }, [asset?.id, resolution]);

  const currentUrl =
    !hasError && candidateIndex < candidates.length && !isLogoFailed(candidates[candidateIndex])
      ? candidates[candidateIndex]
      : null;

  const handleImageLoad = () => {
    if (currentUrl) {
      saveCompanyLogo(
        {
          name: displayName,
          symbol: effectiveSymbol,
          isin: effectiveIsin,
          exchange: effectiveExchange,
          assetType: effectiveCategory,
          provider: effectiveProvider,
        },
        currentUrl
      );
    }
  };

  const handleImageError = () => {
    const failedUrl = candidates[candidateIndex];
    if (failedUrl) {
      markLogoFailed(failedUrl);
      if (getCachedLogo(resolution.cacheKey) === failedUrl || resolution.source === 'database') {
        removeCachedLogo(resolution.cacheKey);
      }
    }

    const nextIndex = candidates.findIndex((u, i) => i > candidateIndex && !isLogoFailed(u));
    if (nextIndex !== -1) {
      setCandidateIndex(nextIndex);
    } else {
      setHasError(true);
    }
  };

  // Dimensions & typography classes
  const getSizeStyles = () => {
    if (typeof size === 'number') {
      return {
        style: {
          width: `${size}px`,
          height: `${size}px`,
          minWidth: `${size}px`,
          minHeight: `${size}px`,
        },
        textSize: size <= 28 ? 'text-[10px]' : size <= 36 ? 'text-xs' : 'text-sm font-bold',
        iconSize: Math.max(12, Math.floor(size * 0.45)),
      };
    }

    switch (size) {
      case 'xs':
        return { dimensions: 'w-6 h-6 min-w-6 min-h-6', textSize: 'text-[9px] font-bold', iconSize: 12 };
      case 'sm':
        return { dimensions: 'w-8 h-8 min-w-8 min-h-8', textSize: 'text-[11px] font-bold', iconSize: 14 };
      case 'lg':
        return { dimensions: 'w-12 h-12 min-w-12 min-h-12', textSize: 'text-base font-bold', iconSize: 22 };
      case 'xl':
        return { dimensions: 'w-16 h-16 min-w-16 min-h-16', textSize: 'text-lg font-bold', iconSize: 28 };
      case 'md':
      default:
        return { dimensions: 'w-10 h-10 min-w-10 min-h-10', textSize: 'text-xs font-bold', iconSize: 18 };
    }
  };

  const { dimensions, style, textSize, iconSize } = getSizeStyles();

  const shapeClass =
    shape === 'circle' ? 'rounded-full' : shape === 'square' ? 'rounded-md' : 'rounded-xl';

  const renderFallback = () => {
    switch (effectiveCategory) {
      case 'Stock':
        return (
          <div
            className={`w-full h-full flex items-center justify-center bg-gradient-to-br from-indigo-500/15 via-blue-500/10 to-indigo-600/20 text-indigo-600 dark:text-indigo-300 font-bold font-sans tracking-tight border border-indigo-500/25 shadow-inner ${shapeClass}`}
          >
            {showCategoryIcon ? <TrendingUp size={iconSize} /> : <span className={textSize}>{initials}</span>}
          </div>
        );
      case 'ETF':
        return (
          <div
            className={`w-full h-full flex items-center justify-center bg-gradient-to-br from-emerald-500/15 via-teal-500/10 to-emerald-600/20 text-emerald-600 dark:text-emerald-300 font-bold font-sans tracking-tight border border-emerald-500/25 shadow-inner ${shapeClass}`}
          >
            {showCategoryIcon ? <Layers size={iconSize} /> : <span className={textSize}>{initials}</span>}
          </div>
        );
      case 'Mutual Fund':
        return (
          <div
            className={`w-full h-full flex items-center justify-center bg-gradient-to-br from-purple-500/15 via-violet-500/10 to-purple-600/20 text-purple-600 dark:text-purple-300 font-bold font-sans tracking-tight border border-purple-500/25 shadow-inner ${shapeClass}`}
          >
            {showCategoryIcon ? <Landmark size={iconSize} /> : <span className={textSize}>{initials}</span>}
          </div>
        );
      case 'IPO':
        return (
          <div
            className={`w-full h-full flex items-center justify-center bg-gradient-to-br from-amber-500/15 via-orange-500/10 to-amber-600/20 text-amber-600 dark:text-amber-300 font-bold font-sans tracking-tight border border-amber-500/25 shadow-inner ${shapeClass}`}
          >
            {showCategoryIcon ? <Sparkles size={iconSize} /> : <span className={textSize}>{initials}</span>}
          </div>
        );
      case 'Digital Gold':
        return (
          <div
            className={`w-full h-full flex items-center justify-center bg-gradient-to-br from-amber-400/20 via-yellow-500/20 to-amber-600/25 text-amber-600 dark:text-amber-300 font-bold font-sans tracking-tight border border-amber-400/30 shadow-inner ${shapeClass}`}
          >
            {showCategoryIcon ? <Coins size={iconSize} /> : <span className={textSize}>{initials}</span>}
          </div>
        );
      case 'Digital Silver':
        return (
          <div
            className={`w-full h-full flex items-center justify-center bg-gradient-to-br from-slate-300/30 via-slate-400/20 to-slate-500/25 text-slate-700 dark:text-slate-200 font-bold font-sans tracking-tight border border-slate-400/30 shadow-inner ${shapeClass}`}
          >
            {showCategoryIcon ? <Coins size={iconSize} /> : <span className={textSize}>{initials}</span>}
          </div>
        );
      case 'Crypto':
        return (
          <div
            className={`w-full h-full flex items-center justify-center bg-gradient-to-br from-cyan-500/15 via-sky-500/10 to-cyan-600/20 text-cyan-600 dark:text-cyan-300 font-bold font-sans tracking-tight border border-cyan-500/25 shadow-inner ${shapeClass}`}
          >
            {showCategoryIcon ? <Coins size={iconSize} /> : <span className={textSize}>{initials}</span>}
          </div>
        );
      case 'Fixed Deposit':
        return (
          <div
            className={`w-full h-full flex items-center justify-center bg-gradient-to-br from-rose-500/15 via-pink-500/10 to-rose-600/20 text-rose-600 dark:text-rose-300 font-bold font-sans tracking-tight border border-rose-500/25 shadow-inner ${shapeClass}`}
          >
            {showCategoryIcon ? <Building2 size={iconSize} /> : <span className={textSize}>{initials}</span>}
          </div>
        );
      case 'Bond':
        return (
          <div
            className={`w-full h-full flex items-center justify-center bg-gradient-to-br from-blue-500/15 via-indigo-500/10 to-blue-600/20 text-blue-600 dark:text-blue-300 font-bold font-sans tracking-tight border border-blue-500/25 shadow-inner ${shapeClass}`}
          >
            {showCategoryIcon ? <Award size={iconSize} /> : <span className={textSize}>{initials}</span>}
          </div>
        );
      case 'Other':
      default:
        return (
          <div
            className={`w-full h-full flex items-center justify-center bg-gradient-to-br from-slate-500/15 via-slate-600/15 to-slate-700/20 text-slate-600 dark:text-slate-300 font-bold font-sans tracking-tight border border-slate-500/25 shadow-inner ${shapeClass}`}
          >
            {showCategoryIcon ? <Briefcase size={iconSize} /> : <span className={textSize}>{initials}</span>}
          </div>
        );
    }
  };

  const showingImage = !hasError && Boolean(currentUrl);

  return (
    <div
      style={style}
      className={`relative flex items-center justify-center shrink-0 overflow-hidden shadow-sm transition-all ${shapeClass} ${dimensions || ''} ${
        showingImage
          ? 'bg-white dark:bg-slate-100/95 border border-slate-200/80 dark:border-slate-700/80'
          : 'bg-slate-100 dark:bg-[#111622]'
      } ${className}`}
    >
      {showingImage && currentUrl ? (
        <img
          src={currentUrl}
          alt={`${displayName} logo`}
          loading="lazy"
          decoding="async"
          onLoad={handleImageLoad}
          onError={handleImageError}
          className="w-full h-full object-contain p-1.5 select-none transition-opacity duration-200"
        />
      ) : (
        renderFallback()
      )}
    </div>
  );
};
