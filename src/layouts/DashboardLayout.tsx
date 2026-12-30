import React, { Suspense, lazy, useState, useEffect } from 'react';
import { useApp } from '../contexts/AppContext';
import SplashScreen from '../components/SplashScreen';
import {
  LayoutDashboard,
  Briefcase,
  Calendar,
  Target,
  BarChart3,
  Settings,
  User,
  Coins,
  Wallet,
  Menu,
  X
} from 'lucide-react';
import { SwitchMode } from '../components/ui/switch-mode';

const EditProfile = lazy(() =>
  import('../components/ui/edit-profile').then((m) => ({ default: m.EditProfile }))
);

interface DashboardLayoutProps {
  children: React.ReactNode;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({ children }) => {
  const [showSplash, setShowSplash] = useState(true);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timeout = prefersReduced ? 200 : 1300;
    const timer = setTimeout(() => setShowSplash(false), timeout);
    return () => clearTimeout(timer);
  }, []);

  // Lock background scrolling and allow Escape key dismissal when mobile drawer is open
  useEffect(() => {
    if (!isMobileSidebarOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMobileSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMobileSidebarOpen]);

  const { activeTab, navigateTo, userProfile, updateUserProfile, isEditProfileOpen, openEditProfile, closeEditProfile } = useApp();

  const navigationItems = [
    { id: 'dashboard', name: '📊 Dashboard', icon: LayoutDashboard },
    { id: 'investments', name: '📈 Investments', icon: Briefcase },
    { id: 'portfolio', name: '💼 Portfolio', icon: Wallet },
    { id: 'monthly', name: '🗓️ Monthly', icon: Calendar },
    { id: 'goals', name: '🎯 Goals', icon: Target },
    { id: 'reports', name: '📑 Reports', icon: BarChart3 },
    { id: 'money-tracker', name: '💸 Money Tracker', icon: Coins },
    { id: 'settings', name: '⚙️ Settings', icon: Settings },
  ];

  // Map active tab to page headers
  const pageHeaders: Record<string, string> = {
    dashboard: '📊 Dashboard',
    investments: '📈 Investments Portfolio',
    portfolio: '💼 My Portfolio',
    monthly: '🗓️ Monthly Target & Goals',
    goals: '🎯 Financial Goals',
    reports: '📑 Investment Reports',
    settings: '⚙️ System Settings',
    'money-tracker': '💸 Money Tracker',
  };

  const getTodayDateString = () => {
    const options: Intl.DateTimeFormatOptions = {
      weekday: 'long',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    };
    return new Date().toLocaleDateString('en-US', options);
  };

  const renderSidebarContent = (variant: 'mobile' | 'desktop') => {
    const isMobile = variant === 'mobile';
    return (
      <>
        {/* Logo Section */}
        <div
          className={`border-b border-slate-150 dark:border-slate-850 flex items-center justify-between gap-3 ${
            isMobile ? 'p-5' : 'p-4 lg:p-6 md:justify-center lg:justify-between'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <img src="/logo.svg" alt="FridayTrack logo" className="h-9 w-9 object-contain shrink-0" />
            <div className={isMobile ? 'block' : 'hidden lg:block'}>
              <span className="font-brand font-semibold text-xl bg-gradient-to-r from-slate-900 to-indigo-950 dark:from-white dark:to-indigo-200 bg-clip-text text-transparent">
                Friday
              </span>
              <span className="block text-[10px] text-slate-400 font-semibold tracking-wider uppercase">
                INVEST TRACK
              </span>
            </div>
          </div>
          {isMobile && (
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(false)}
              aria-label="Close Navigation"
              className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-700 dark:hover:text-slate-350 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav
          aria-label={isMobile ? 'Mobile Navigation' : 'Sidebar Navigation'}
          className={`flex-1 space-y-1.5 overflow-y-auto overscroll-contain ${
            isMobile ? 'p-4' : 'p-2.5 lg:p-4'
          }`}
        >
          {navigationItems.map(item => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const cleanName = item.name.replace(/^[^\s]+\s+/, '');
            return (
              <button
                key={item.id}
                type="button"
                title={cleanName}
                aria-label={cleanName}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  navigateTo(item.id);
                  if (isMobile) setIsMobileSidebarOpen(false);
                }}
                className={`w-full flex items-center rounded-xl text-sm font-display font-medium transition-all duration-150 cursor-pointer group min-h-[44px] ${
                  isMobile
                    ? 'gap-3 px-4 py-3'
                    : 'md:justify-center lg:justify-start md:px-2 lg:px-4 py-2.5 lg:py-3 gap-3'
                } ${isActive
                  ? `bg-indigo-50 dark:bg-indigo-950/20 text-indigo-650 dark:text-indigo-400 shadow-sm ${
                      isMobile ? 'border-l-4 border-indigo-500 pl-3' : 'md:border-l-0 lg:border-l-4 border-indigo-500 lg:pl-3'
                    }`
                  : 'text-slate-550 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/30 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
              >
                <div className="w-5 h-5 flex items-center justify-center shrink-0">
                  <Icon className={`h-5 w-5 group-hover:scale-105 transition-transform duration-150 ${isActive ? 'text-indigo-500' : 'text-slate-405 dark:text-slate-550'}`} />
                </div>
                <span
                  className={`text-left flex-1 select-none whitespace-normal leading-tight ${
                    isMobile ? 'block' : 'hidden lg:block'
                  }`}
                >
                  {item.name}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Profile Info */}
        <div
          className={`border-t border-slate-150 dark:border-slate-855 bg-slate-50/50 dark:bg-slate-900/10 ${
            isMobile ? 'p-4' : 'p-2.5 lg:p-4'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              openEditProfile();
              if (isMobile) setIsMobileSidebarOpen(false);
            }}
            className={`w-full flex items-center gap-3 p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/50 text-left transition-all cursor-pointer group min-h-[44px] ${
              isMobile ? '' : 'md:justify-center lg:justify-start'
            }`}
            title="Edit Profile"
            aria-label="Edit Profile"
          >
            <img
              src={userProfile.avatarUrl}
              alt="Profile Avatar"
              loading="lazy"
              onError={(e) => {
                (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=256&auto=format&fit=crop';
              }}
              className="h-10 w-10 rounded-full object-cover shrink-0 ring-2 ring-indigo-500/20 group-hover:ring-indigo-500 transition-all"
            />
            <div className={`overflow-hidden flex-1 ${isMobile ? 'block' : 'hidden lg:block'}`}>
              <span className="block font-bold text-sm truncate text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                {userProfile.fullName}
              </span>
              <span className="block text-[11px] text-slate-400 dark:text-slate-500 truncate font-semibold">
                {userProfile.investorTier || 'Free Tier'}
              </span>
            </div>
          </button>
        </div>
      </>
    );
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[#f8fafc] text-slate-800 dark:bg-[#08090d] dark:text-slate-100 transition-colors duration-200 animate-fade-in overflow-x-clip">
      {showSplash && <SplashScreen />}

      {/* Mobile Drawer Sidebar (< 768px) */}
      <div
        id="mobile-nav-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Navigation menu"
        aria-hidden={!isMobileSidebarOpen}
        className={`fixed inset-0 z-50 md:hidden transition-opacity duration-200 ${isMobileSidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
      >
        {/* Overlay backdrop */}
        <div
          className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
          onClick={() => setIsMobileSidebarOpen(false)}
        />
        {/* Drawer panel */}
        <aside
          className={`absolute inset-y-0 left-0 w-[82vw] max-w-[300px] bg-white dark:bg-[#0d0f17] flex flex-col border-r border-slate-200 dark:border-slate-850 h-full shadow-2xl transition-transform duration-300 ease-out transform ${isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
            }`}
        >
          {renderSidebarContent('mobile')}
        </aside>
      </div>

      <div className="flex flex-1 min-w-0">
        {/* Tablet Compact Rail (768px-1023px) & Desktop Full Sidebar (1024px+) */}
        <aside className="hidden md:flex flex-col w-20 lg:w-64 border-r border-slate-200 dark:border-slate-850 bg-white dark:bg-[#0d0f17] shrink-0 sticky top-0 h-dvh animate-slide-in transition-[width] duration-200">
          {renderSidebarContent('desktop')}
        </aside>

        {/* Main Content Pane */}
        <div className="flex-1 flex flex-col min-w-0 pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-0">
          {/* Header */}
          <header className="sticky top-0 z-40 bg-white/85 dark:bg-[#08090d]/85 backdrop-blur-md border-b border-slate-200 dark:border-slate-855 px-3 sm:px-6 lg:px-8 py-3 sm:py-4 flex items-center justify-between gap-2 transition-colors">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setIsMobileSidebarOpen(true)}
                aria-expanded={isMobileSidebarOpen}
                aria-controls="mobile-nav-drawer"
                className="md:hidden p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0e111a] hover:bg-slate-55 dark:hover:bg-slate-900 text-slate-600 dark:text-slate-405 cursor-pointer transition-all active:scale-95 flex items-center justify-center shrink-0 min-h-[44px] min-w-[44px]"
                aria-label="Open Navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0 flex-1">
                <h1 className="font-display text-base sm:text-xl md:text-2xl font-bold text-slate-950 dark:text-white capitalize tracking-tight m-0 truncate">
                  {pageHeaders[activeTab] || 'Investment Tracker'}
                </h1>
                <p className="text-[11px] sm:text-sm font-medium text-slate-400 dark:text-slate-550 mt-0.5 truncate m-0">
                  {getTodayDateString()}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {/* SwitchMode Theme Toggle */}
              <SwitchMode width={60} height={32} />

              {/* Profile Shortcut */}
              <button
                type="button"
                onClick={openEditProfile}
                className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0e111a] hover:bg-indigo-50/40 hover:border-indigo-500/20 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 transition-all active:scale-95 shadow-sm cursor-pointer flex items-center justify-center min-h-[44px] min-w-[44px]"
                aria-label="Edit Profile"
                title="Edit Profile"
              >
                <User className="h-5 w-5" />
              </button>
            </div>
          </header>

          {/* Main Dashboard Container */}
          <main className="flex-1 px-3 sm:px-6 lg:px-8 py-4 sm:py-6 max-w-7xl w-full mx-auto animate-fade-in min-w-0 overflow-x-clip">
            {children}
          </main>
        </div>
      </div>

      {/* Mobile Bottom Navigation Bar (< 768px) */}
      <nav
        aria-label="Quick Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0a0c14]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-850 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex items-center gap-1 overflow-x-auto no-scrollbar scroll-smooth shadow-2xl"
      >
        {navigationItems.map(item => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const cleanName = item.name.replace(/^[^\s]+\s+/, '');
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-3 rounded-xl transition-all duration-150 active:scale-95 cursor-pointer shrink-0 font-display font-medium min-h-[44px] min-w-[54px] ${isActive
                ? 'text-indigo-650 dark:text-indigo-400 bg-indigo-50/50 dark:bg-indigo-950/30'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              title={cleanName}
            >
              <Icon className={`h-5 w-5 transition-transform duration-200 ${isActive ? 'scale-110 text-indigo-500' : ''}`} />
              <span className="text-[10px] font-medium tracking-wide whitespace-nowrap">{cleanName}</span>
            </button>
          );
        })}
      </nav>

      {/* Lazy-mounted User Profile Editing Modal */}
      {isEditProfileOpen && (
        <Suspense fallback={null}>
          <EditProfile
            isOpen={isEditProfileOpen}
            onClose={closeEditProfile}
            initialData={userProfile}
            onSave={(updated) => updateUserProfile(updated)}
          />
        </Suspense>
      )}
    </div>
  );
};
