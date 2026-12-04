"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "@/app/components/ThemeProvider";
import {
  LayoutDashboard,
  FolderKanban,
  Users,
  FileSpreadsheet,
  ClipboardCheck,
  ShieldCheck,
  Coins,
  FileText,
  Settings,
  LogOut,
  Menu,
  Sun,
  Moon,
  Sprout,
  Radio,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

export interface AppShellUser {
  userId: string;
  name: string;
  email: string;
  orgName: string;
  role: "ADMIN" | "CSR_MANAGER" | "ENUMERATOR" | "REVIEWER" | "VIEWER";
}

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  roles: AppShellUser["role"][];
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/dashboard",
    label: "Dashboard Portofolio",
    icon: LayoutDashboard,
    roles: ["ADMIN", "CSR_MANAGER", "ENUMERATOR", "REVIEWER", "VIEWER"],
  },
  {
    href: "/programs",
    label: "Program CSR",
    icon: FolderKanban,
    roles: ["ADMIN", "CSR_MANAGER", "ENUMERATOR", "REVIEWER", "VIEWER"],
  },
  {
    href: "/objects",
    label: "Objek CSR",
    icon: Users,
    roles: ["ADMIN", "CSR_MANAGER", "ENUMERATOR", "REVIEWER", "VIEWER"],
  },
  {
    href: "/forms",
    label: "Form Builder",
    icon: FileSpreadsheet,
    roles: ["ADMIN", "CSR_MANAGER", "REVIEWER"],
  },
  {
    href: "/surveys",
    label: "Pengumpulan Survei",
    icon: ClipboardCheck,
    roles: ["ADMIN", "CSR_MANAGER", "ENUMERATOR"],
  },
  {
    href: "/surveys/review",
    label: "Verifikasi & QA",
    icon: ShieldCheck,
    roles: ["ADMIN", "CSR_MANAGER", "REVIEWER"],
  },
  {
    href: "/proxies",
    label: "Proxy Library",
    icon: Coins,
    roles: ["ADMIN", "CSR_MANAGER", "REVIEWER"],
  },
  {
    href: "/reports",
    label: "Laporan SROI",
    icon: FileText,
    roles: ["ADMIN", "CSR_MANAGER", "REVIEWER", "VIEWER"],
  },
  {
    href: "/ai-analyzer",
    label: "AI Analyzer (MVP)",
    icon: Sparkles,
    roles: ["ADMIN", "CSR_MANAGER", "ENUMERATOR", "REVIEWER", "VIEWER"],
  },
  {
    href: "/admin",
    label: "Admin & Audit",
    icon: Settings,
    roles: ["ADMIN"],
  },
];

const ROLE_BADGE: Record<AppShellUser["role"], string> = {
  ADMIN: "Admin Platform",
  CSR_MANAGER: "CSR Manager",
  ENUMERATOR: "Enumerator",
  REVIEWER: "Reviewer",
  VIEWER: "Viewer",
};

export function AppShell({
  user,
  children,
}: {
  user: AppShellUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [sseConnected, setSseConnected] = React.useState(false);

  // Realtime SSE listener (R-DASH-4: <= 5s latency)
  React.useEffect(() => {
    const es = new EventSource("/api/stream");
    es.onopen = () => setSseConnected(true);
    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type && data.type !== "CONNECTED") {
          toast.info(data.message || "Data diperbarui secara realtime");
          router.refresh();
        }
      } catch {
        // ignore parse errors
      }
    };
    es.onerror = () => {
      setSseConnected(false);
    };
    return () => {
      es.close();
    };
  }, [router]);

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const initials = user.name
    .split(" ")
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();

  const NavContent = ({ onNavigate }: { onNavigate?: () => void }) => (
    <nav aria-label="Navigasi Utama" className="flex flex-col gap-1 px-2.5 py-2">
      {visibleNav.map((item) => {
        const Icon = item.icon;
        const active =
          pathname === item.href ||
          (item.href !== "/dashboard" &&
            item.href !== "/surveys" &&
            pathname.startsWith(item.href + "/")) ||
          (item.href === "/surveys" && pathname === "/surveys");
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-[background-color,color] duration-150",
              active
                ? "bg-sidebar-accent text-sidebar-accent-foreground"
                : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
            )}
          >
            <Icon
              className={cn(
                "size-4 shrink-0",
                active ? "text-primary" : "text-muted-foreground"
              )}
              strokeWidth={active ? 2 : 1.75}
            />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen lg:h-dvh lg:overflow-hidden flex bg-background">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:h-full border-r border-sidebar-border bg-sidebar shrink-0">
        <div className="h-14 flex items-center gap-2.5 px-4 border-b border-sidebar-border">
          <div className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center border border-primary/20">
            <Sprout className="size-4" strokeWidth={2} />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold tracking-tight truncate">
              SROI Platform
            </p>
            <p className="text-[11px] text-muted-foreground truncate">
              {user.orgName}
            </p>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto py-2">
          <NavContent />
        </div>
        <div className="p-3 border-t border-sidebar-border flex items-center justify-between text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Radio
              className={cn(
                "size-3.5",
                sseConnected ? "text-emerald-600" : "text-muted-foreground"
              )}
            />
            {sseConnected ? "Realtime aktif" : "Menghubungkan..."}
          </span>
          <Badge variant="secondary" className="text-[10px] font-medium">
            {ROLE_BADGE[user.role]}
          </Badge>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 lg:h-full lg:overflow-y-auto">
        {/* Topbar */}
        <header className="no-print h-14 border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-30 flex items-center justify-between px-4 lg:px-6 gap-3">
          <div className="flex items-center gap-2">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    className="lg:hidden"
                    aria-label="Buka menu navigasi"
                  />
                }
              >
                <Menu className="size-5" />
              </SheetTrigger>
              <SheetContent
                side="left"
                className="w-68 p-0 overscroll-contain bg-sidebar"
              >
                <SheetHeader className="h-14 flex flex-row items-center gap-2.5 px-4 border-b border-sidebar-border">
                  <div className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                    <Sprout className="size-4" />
                  </div>
                  <SheetTitle className="text-sm font-semibold">
                    SROI Platform
                  </SheetTitle>
                </SheetHeader>
                <div className="py-2">
                  <NavContent onNavigate={() => setMobileOpen(false)} />
                </div>
              </SheetContent>
            </Sheet>
            <span className="text-sm font-medium text-muted-foreground hidden sm:inline">
              {user.orgName}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Ganti tema terang/gelap"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              <Sun className="size-4 rotate-0 scale-100 transition-transform dark:-rotate-90 dark:scale-0" />
              <Moon className="absolute size-4 rotate-90 scale-0 transition-transform dark:rotate-0 dark:scale-100" />
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    className="h-9 gap-2 px-2 rounded-lg"
                  />
                }
              >
                <Avatar className="size-7">
                  <AvatarFallback className="text-xs bg-primary/10 text-primary font-medium">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <div className="hidden md:flex flex-col items-start text-left">
                  <span className="text-xs font-medium leading-none">
                    {user.name}
                  </span>
                  <span className="text-[10px] text-muted-foreground mt-0.5">
                    {ROLE_BADGE[user.role]}
                  </span>
                </div>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-1">
                    <p className="text-sm font-medium leading-none">
                      {user.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {user.email}
                    </p>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={handleLogout}
                  className="text-destructive focus:text-destructive cursor-pointer"
                >
                  <LogOut className="size-4 mr-2" />
                  Keluar
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
