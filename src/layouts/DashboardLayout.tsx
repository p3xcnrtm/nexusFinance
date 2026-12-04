import React, { useEffect, useState } from 'react';
import { Link, useLocation, Outlet } from 'react-router-dom';
import {
  LayoutDashboard,
  Wallet,
  ArrowUpRight,
  ArrowDownLeft,
  History,
  PieChart,
  Users,
  ShieldCheck,
  LifeBuoy,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Brand } from '../components/ui';

const menuItems = [
  { name: 'Overview', icon: LayoutDashboard, path: '/dashboard' },
  { name: 'Portfolio', icon: PieChart, path: '/dashboard/portfolio' },
  { name: 'Opportunities', icon: Wallet, path: '/dashboard/plans' },
  { name: 'Funding', icon: ArrowDownLeft, path: '/dashboard/deposit' },
  { name: 'Withdraw', icon: ArrowUpRight, path: '/dashboard/withdraw' },
  { name: 'Activity', icon: History, path: '/dashboard/history' },
  { name: 'Referrals', icon: Users, path: '/dashboard/referral' },
  { name: 'Verification', icon: ShieldCheck, path: '/dashboard/kyc' },
  { name: 'Support', icon: LifeBuoy, path: '/dashboard/support' },
];

function useNarrowScreen() {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 767px)');
    const update = () => setNarrow(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return narrow;
}

export default function DashboardLayout() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const narrow = useNarrowScreen();
  const location = useLocation();
  const { user, logout } = useAuth();
  const userName = user?.fullName || 'Investor';

  const handleLogout = () => {
    localStorage.removeItem('isAuthenticated');
    localStorage.removeItem('userEmail');
    localStorage.removeItem('userName');
    logout();
  };

  return (
    <div className="min-h-screen bg-nexus-dark text-slate-100 md:flex">
      {isSidebarOpen && (
        <button
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-black/60 md:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      <aside
        inert={narrow && !isSidebarOpen ? true : undefined}
        aria-hidden={narrow && !isSidebarOpen ? true : undefined}
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-nexus-line bg-nexus-navy transition-transform md:sticky md:top-0 md:h-screen md:translate-x-0 ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 py-5">
          <Brand to="/dashboard" />
          <button aria-label="Close menu" onClick={() => setIsSidebarOpen(false)} className="text-slate-400 md:hidden">
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2" aria-label="Account">
          {menuItems.map((item) => {
            const isActive = location.pathname === item.path;
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setIsSidebarOpen(false)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex min-h-11 items-center gap-3 border-l-2 px-3 py-2.5 text-sm ${
                  isActive
                    ? 'border-nexus-gold bg-white/[0.04] text-white'
                    : 'border-transparent text-slate-400 hover:bg-white/[0.03] hover:text-white'
                }`}
              >
                <item.icon className="h-4 w-4" />
                {item.name}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-nexus-line p-3">
          <button onClick={handleLogout} className="btn btn-danger w-full justify-start">
            <LogOut className="h-4 w-4" />
            Log out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-2 border-b border-nexus-line bg-nexus-dark/95 px-3 pt-[env(safe-area-inset-top)] backdrop-blur md:px-8">
          <button aria-label="Open menu" onClick={() => setIsSidebarOpen(true)} className="grid h-11 w-11 place-items-center text-slate-300 md:hidden">
            <Menu className="h-5 w-5" />
          </button>
          <p className="hidden text-xs uppercase tracking-[0.16em] text-slate-500 md:block">Your investment account</p>
          <div className="flex min-w-0 items-center gap-3">
            <div className="min-w-0 text-right">
              <p className="truncate text-sm text-white">{userName}</p>
              <p className="text-[0.7rem] uppercase tracking-wider text-slate-500">{user?.kycStatus || 'Unverified'}</p>
            </div>
            <span className="grid h-9 w-9 place-items-center border border-nexus-line text-sm text-nexus-gold">
              {userName.charAt(0)}
            </span>
          </div>
        </header>
        <div className="flex-1 px-3 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:px-8 md:py-8">
          <div className="mx-auto w-full max-w-6xl">
            <Outlet />
          </div>
        </div>
      </div>
    </div>
  );
}
