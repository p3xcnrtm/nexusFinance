import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, Outlet } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  ArrowUpRight,
  ArrowDownLeft,
  ShieldCheck,
  MessageSquare,
  LogOut,
  Menu,
  X,
  Bell,
  Settings,
  FileText,
} from 'lucide-react';
import { Brand } from '../components/ui';

const menuItems = [
  { name: 'Overview', icon: LayoutDashboard, path: '/admin/dashboard' },
  { name: 'Users', icon: Users, path: '/admin/users' },
  { name: 'Deposits', icon: ArrowDownLeft, path: '/admin/deposits' },
  { name: 'Withdrawals', icon: ArrowUpRight, path: '/admin/withdrawals' },
  { name: 'Verification', icon: ShieldCheck, path: '/admin/kyc' },
  { name: 'Support', icon: MessageSquare, path: '/admin/support' },
  { name: 'Logs', icon: FileText, path: '/admin/logs' },
  { name: 'Announcements', icon: Bell, path: '/admin/announcements' },
  { name: 'Settings', icon: Settings, path: '/admin/settings' },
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

export default function AdminLayout() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const narrow = useNarrowScreen();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (location.pathname === '/admin' || location.pathname === '/admin/') {
      navigate('/admin/dashboard', { replace: true });
    }
  }, [location.pathname, navigate]);

  const handleLogout = async () => {
    localStorage.removeItem('isAdminAuthenticated');
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.assign('/admin/login');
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
          <div>
            <Brand to="/admin/dashboard" />
            <p className="mt-1 pl-10 text-[0.65rem] uppercase tracking-[0.16em] text-slate-500">Operations</p>
          </div>
          <button aria-label="Close menu" onClick={() => setIsSidebarOpen(false)} className="text-slate-400 md:hidden">
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2" aria-label="Administration">
          {menuItems.map((item) => {
            const isActive = item.path === '/admin/dashboard'
              ? location.pathname === '/admin' || location.pathname === '/admin/' || location.pathname === '/admin/dashboard'
              : location.pathname === item.path;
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
            Sign out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-2 border-b border-nexus-line bg-nexus-dark/95 px-3 pt-[env(safe-area-inset-top)] backdrop-blur md:px-8">
          <button aria-label="Open menu" onClick={() => setIsSidebarOpen(true)} className="grid h-11 w-11 place-items-center text-slate-300 md:hidden">
            <Menu className="h-5 w-5" />
          </button>
          <p className="hidden text-xs uppercase tracking-[0.16em] text-slate-500 md:block">Administration</p>
          <p className="text-sm text-slate-300">Administrator</p>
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
