import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import {
  ChevronRight,
  LogOut,
  Menu,
  Moon,
  RotateCw,
  Settings,
  Sun,
} from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router";
import { Popover } from "@/components/ui/Menu";
import { Avatar } from "@/components/ui/Misc";
import { ConfirmDialog } from "@/components/ui/Modal";
import { PageLoader } from "@/components/ui/States";
import { useAuth } from "@/context/AuthContext";
import { usePreferences } from "@/context/PreferencesContext";
import { cn } from "@/lib/cn";
import { ROLE_LABEL } from "@/lib/labels";
import { GlobalSearch } from "./GlobalSearch";
import { navItemFor } from "./nav";
import { NotificationsMenu } from "./NotificationsMenu";
import { PageContextProvider, usePageContextValue } from "./PageContext";
import { Sidebar } from "./Sidebar";

const COLLAPSED_KEY = "agripulse.sidebar.collapsed";

function Breadcrumbs() {
  const { pathname } = useLocation();
  const context = usePageContextValue();

  const segments = pathname.split("/").filter(Boolean);

  if (segments.length === 0) {
    return (
      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-1.5 text-xs"
      >
        <span className="font-semibold text-slate-900 dark:text-white">
          Dashboard
        </span>
      </nav>
    );
  }

  const rootItem = navItemFor(`/${segments[0]}`);

  const crumbs: { label: string; to?: string }[] = [{ label: "Home", to: "/" }];

  if (segments.length === 1) {
    crumbs.push({ label: rootItem?.label ?? segments[0] });
  } else {
    crumbs.push({
      label: rootItem?.label ?? segments[0],
      to: `/${segments[0]}`,
    });

    const subLabel = context || segments[1];
    crumbs.push({ label: subLabel });
  }

  return (
    <nav
      aria-label="Breadcrumb"
      className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-medium"
    >
      {crumbs.map((crumb, idx) => {
        const isLast = idx === crumbs.length - 1;
        return (
          <div key={idx} className="flex items-center gap-1.5">
            {idx > 0 && (
              <ChevronRight className="size-3 text-slate-400 dark:text-slate-500 shrink-0" />
            )}
            {isLast || !crumb.to ? (
              <span className="font-semibold text-slate-900 dark:text-white truncate max-w-[190px]">
                {crumb.label}
              </span>
            ) : (
              <Link
                to={crumb.to}
                className="text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors truncate max-w-[150px]"
              >
                {crumb.label}
              </Link>
            )}
          </div>
        );
      })}
    </nav>
  );
}

function Topbar({ onOpenMobile }: { onOpenMobile: () => void }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { prefs, update } = usePreferences();
  const queryClient = useQueryClient();
  const isFetching = useIsFetching() > 0;

  const [isReloading, setIsReloading] = useState(false);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  const isDark =
    prefs.theme === "dark" ||
    (prefs.theme === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);

  const toggleTheme = (event: React.MouseEvent<HTMLButtonElement>) => {
    const next = isDark ? "light" : "dark";

    // Check if View Transition API is supported
    if (!document.startViewTransition) {
      document.documentElement.classList.toggle("dark", next === "dark");
      void update({ theme: next });
      return;
    }

    const x = event.clientX;
    const y = event.clientY;
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );

    const transition = document.startViewTransition(() => {
      document.documentElement.classList.toggle("dark", next === "dark");
      void update({ theme: next });
    });

    transition.ready.then(() => {
      const clipPath = [
        `circle(0px at ${x}px ${y}px)`,
        `circle(${endRadius}px at ${x}px ${y}px)`,
      ];
      document.documentElement.animate(
        {
          clipPath: clipPath,
        },
        {
          duration: 550,
          easing: "cubic-bezier(0.16, 1, 0.3, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      );
    });
  };

  const handleReload = async () => {
    setIsReloading(true);
    try {
      await queryClient.refetchQueries({ type: "active" });
    } finally {
      setTimeout(() => setIsReloading(false), 500);
    }
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line/70 dark:border-white/10 bg-surface/80 dark:bg-[#071712]/80 px-4 backdrop-blur-xl text-ink shadow-xs sm:px-6 transition-colors">
      {/* Mobile Hamburger */}
      <button
        onClick={onOpenMobile}
        className="rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white lg:hidden transition-colors"
        aria-label="Open navigation"
      >
        <Menu className="size-5" />
      </button>

      {/* Breadcrumb Trail Navigation on Navbar Left Side */}
      <div className="hidden min-w-0 md:flex items-center">
        <Breadcrumbs />
      </div>

      {/* Centered Global Search */}
      <div className="flex flex-1 justify-end md:justify-center lg:px-6">
        <GlobalSearch />
      </div>

      {/* Right Controls: Notifications Drawer, Theme Toggle, Profile */}
      <div className="flex items-center gap-2">
        {/* Notifications Slide-in Drawer Trigger */}
        <NotificationsMenu />

        {/* Direct Sun / Moon Theme Switcher */}
        <button
          type="button"
          onClick={toggleTheme}
          title={`Switch to ${isDark ? "Light" : "Dark"} Mode`}
          className="rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white transition-colors"
          aria-label="Toggle theme"
        >
          {isDark ? (
            <Sun className="size-[18px] text-amber-400 hover:text-amber-300" />
          ) : (
            <Moon className="size-[18px] text-slate-600 hover:text-slate-800" />
          )}
        </button>

        {/* Page / Data Reload Shortcut */}
        <button
          type="button"
          onClick={handleReload}
          title="Reload data"
          className="rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white transition-colors"
          aria-label="Reload data"
        >
          <RotateCw
            className={cn(
              "size-[18px] transition-transform",
              (isReloading || isFetching) && "animate-spin text-emerald-500",
            )}
          />
        </button>

        {/* Profile Avatar with Dropdown Menu */}
        <Popover
          align="right"
          placement="bottom"
          className="w-64 p-2 bg-white dark:bg-[#0c221a] border border-slate-200 dark:border-white/10 shadow-2xl rounded-2xl"
          trigger={({ toggle, open }) => (
            <button
              onClick={toggle}
              className={cn(
                "flex items-center gap-2 rounded-full p-0.5 transition-all outline-none focus-visible:ring-2 focus-visible:ring-emerald-500",
                open
                  ? "ring-2 ring-emerald-500 shadow-md"
                  : "hover:ring-2 hover:ring-emerald-500/40",
              )}
              aria-label="User profile menu"
            >
              <Avatar
                name={user?.full_name}
                className="size-8.5 ring-2 ring-emerald-500/30"
              />
            </button>
          )}
        >
          {(close) => (
            <div className="space-y-2">
              <div className="flex items-center gap-3 border-b border-slate-100 dark:border-white/10 px-3 py-2.5">
                <Avatar
                  name={user?.full_name}
                  className="size-10 ring-2 ring-emerald-500/30"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                    {user?.full_name ?? "AgriPulse User"}
                  </div>
                  <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {user?.email ?? ""}
                  </div>
                  {user?.role && (
                    <span className="mt-1 inline-block rounded-full bg-emerald-50 dark:bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                      {ROLE_LABEL[user.role] ?? user.role}
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-0.5 px-1">
                <button
                  type="button"
                  onClick={() => {
                    close();
                    navigate("/settings");
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-300 transition-colors hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white"
                >
                  <Settings className="size-4 text-slate-500 dark:text-slate-400" />
                  <span>Account Settings</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    close();
                    setConfirmLogoutOpen(true);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-rose-600 dark:text-rose-400 transition-colors hover:bg-rose-50 dark:hover:bg-rose-500/10"
                >
                  <LogOut className="size-4 text-rose-500" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          )}
        </Popover>
      </div>

      {/* Logout Confirmation Dialog */}
      <ConfirmDialog
        open={confirmLogoutOpen}
        onClose={() => setConfirmLogoutOpen(false)}
        onConfirm={async () => {
          setConfirmLogoutOpen(false);
          await logout();
        }}
        title="Sign out of AgriPulse?"
        description="Are you sure you want to sign out of your account? You will need to log back in to access the system."
        confirmLabel="Sign out"
        tone="danger"
      />
    </header>
  );
}

export function AppLayout() {
  // Remember the user's choice; default to the icon rail on smaller laptop screens.
  const [collapsed, setCollapsed] = useState(() => {
    try {
      const saved = localStorage.getItem(COLLAPSED_KEY);
      if (saved !== null) return saved === "1";
    } catch {
      /* ignore */
    }
    return typeof window !== "undefined" && window.innerWidth < 1280;
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const { pathname } = useLocation();

  const toggleCollapsed = () =>
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSED_KEY, c ? "0" : "1");
      } catch {
        /* ignore */
      }
      return !c;
    });

  useEffect(() => {
    setMobileOpen(false);
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const esc = (e: KeyboardEvent) =>
      e.key === "Escape" && setMobileOpen(false);
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [mobileOpen]);

  return (
    <PageContextProvider>
      <div className="flex min-h-full bg-canvas text-ink">
        {/* Desktop sidebar: OptiPulse system with auto hover/pin expansion */}
        <div
          className={cn(
            "hidden lg:block shrink-0 relative transition-[width] duration-200 ease-out",
            collapsed ? "w-[64px]" : "w-[245px]"
          )}
        >
          <Sidebar collapsed={collapsed} onToggleCollapse={toggleCollapsed} />
        </div>

        {/* Mobile / tablet navigation drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div
              className="animate-fade-in fixed inset-0 bg-black/50 backdrop-blur-xs"
              onClick={() => setMobileOpen(false)}
            />
            <div className="animate-slide-in fixed inset-y-0 left-0 z-50 w-[min(288px,86vw)] shadow-2xl">
              <Sidebar
                mobile
                onNavigate={() => setMobileOpen(false)}
                onClose={() => setMobileOpen(false)}
              />
            </div>
          </div>
        )}

        {/* Main Content Area: Fixed Topbar + Internal Scrollable Body */}
        <div className="flex h-screen min-w-0 flex-1 flex-col overflow-hidden">
          <Topbar onOpenMobile={() => setMobileOpen(true)} />
          <main className="flex-1 overflow-y-auto overflow-x-hidden scrollbar-thin px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            <div className="mx-auto w-full max-w-[1440px]">
              <Suspense fallback={<PageLoader />}>
                <Outlet />
              </Suspense>
            </div>
          </main>
        </div>
      </div>
    </PageContextProvider>
  );
}
