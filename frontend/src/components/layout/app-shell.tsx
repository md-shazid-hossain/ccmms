"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import {
  Bell,
  ClipboardList,
  FilePlus,
  History,
  LayoutDashboard,
  LogOut,
  RotateCcw,
  Settings,
  ShieldCheck,
  UserCircle,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";

import { useAuth, UserRole } from "@/components/providers/auth-provider";
import { apiFetch } from "@/lib/api";
import { Badge } from "@/components/ui/badge";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarSeparator,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

const NAV_BY_ROLE: Record<UserRole, NavItem[]> = {
  USER: [
    {
      label: "My Complaints",
      href: "/user",
      icon: ClipboardList,
    },
    {
      label: "New Complaint",
      href: "/user/new",
      icon: FilePlus,
    },
    {
      label: "Notifications",
      href: "/notifications",
      icon: Bell,
    },
    {
      label: "Profile",
      href: "/profile",
      icon: UserCircle,
    },
  ],

  ADMIN: [
    {
      label: "Dashboard",
      href: "/admin",
      icon: LayoutDashboard,
    },
    {
      label: "Complaint Queue",
      href: "/admin/complaints",
      icon: ClipboardList,
    },
    {
      label: "Reopen Requests",
      href: "/admin/reopens",
      icon: RotateCcw,
    },
    {
      label: "Accounts",
      href: "/admin/accounts",
      icon: Users,
    },
    {
      label: "Settings",
      href: "/admin/settings",
      icon: Settings,
    },
    {
      label: "Audit History",
      href: "/admin/audit",
      icon: History,
    },
    {
      label: "Notifications",
      href: "/notifications",
      icon: Bell,
    },
    {
      label: "Profile",
      href: "/profile",
      icon: UserCircle,
    },
  ],

  TECHNICIAN: [
    {
      label: "My Jobs",
      href: "/technician",
      icon: Wrench,
    },
    {
      label: "Notifications",
      href: "/notifications",
      icon: Bell,
    },
    {
      label: "Profile",
      href: "/profile",
      icon: UserCircle,
    },
  ],
};

// Sidebar UI
function AppSidebar({ unread }: { unread: number }) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const { isMobile, setOpenMobile } = useSidebar();

  if (!user) return null;

  const navItems = NAV_BY_ROLE[user.role];

  return (
    <Sidebar collapsible="icon">
      {/* Branding */}
      <SidebarHeader className="p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <div className="flex items-center gap-2 overflow-hidden p-1">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <ShieldCheck className="size-5" />
              </div>

              <div className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
                <span className="truncate font-semibold">CCMMS</span>

                <span className="truncate text-xs text-muted-foreground">
                  Management System
                </span>
              </div>
            </div>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarSeparator />

      {/* Role-based navigation */}
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>

          <SidebarGroupContent>
            <nav aria-label="Primary navigation">
              <SidebarMenu>
                {navItems.map((item) => {
                  const active = pathname === item.href;
                  const Icon = item.icon;

                  const hasUnread =
                    item.href === "/notifications" && unread > 0;

                  const tooltip = hasUnread
                    ? `${item.label} (${unread} unread)`
                    : item.label;

                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        isActive={active}
                        tooltip={tooltip}
                        aria-label={tooltip}
                        aria-current={active ? "page" : undefined}
                        render={
                          <Link
                            href={item.href}
                            onClick={() => {
                              if (isMobile) {
                                setOpenMobile(false);
                              }
                            }}
                          />
                        }
                      >
                        <Icon />

                        <span className="min-w-0 truncate group-data-[collapsible=icon]:hidden">
                          {item.label}
                        </span>

                        {hasUnread && (
                          <Badge
                            variant={active ? "secondary" : "destructive"}
                            className="ml-auto shrink-0 group-data-[collapsible=icon]:hidden"
                          >
                            {unread}
                          </Badge>
                        )}
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </nav>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarSeparator />

      {/* User information and logout */}
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <div className="flex items-center gap-2 overflow-hidden p-1">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted font-semibold">
                {user.name?.charAt(0).toUpperCase() || "U"}
              </div>

              <div className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
                <span className="truncate font-medium">{user.name}</span>

                <span className="truncate text-xs text-muted-foreground">
                  {user.role}
                </span>
              </div>
            </div>
          </SidebarMenuItem>

          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip="Sign out"
              aria-label="Sign out"
              onClick={logout}
              className="text-destructive"
            >
              <LogOut />
              <span>Sign out</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}

// Application shell
export function AppShell({
  allowedRoles,
  children,
}: {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [unread, setUnread] = useState(0);

  // Authentication and role-based redirection
  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }

    if (!loading && user && !allowedRoles.includes(user.role)) {
      router.replace(
        user.role === "ADMIN"
          ? "/admin"
          : user.role === "TECHNICIAN"
            ? "/technician"
            : "/user",
      );
    }
  }, [loading, user, allowedRoles, router]);

  // Fetch unread notification count every 15 seconds
  useEffect(() => {
    if (!user) return;

    const loadUnread = () =>
      apiFetch<{ unreadCount: number }>("/notifications/unread-count")
        .then((r) => setUnread(r.unreadCount))
        .catch(() => {});

    loadUnread();

    const timer = setInterval(loadUnread, 15000);

    return () => clearInterval(timer);
  }, [user]);

  // Loading state
  if (loading || !user) {
    return (
      <div className="p-8 text-sm text-muted-foreground">
        Loading workspace...
      </div>
    );
  }

  // Prevent unauthorized content from flashing
  // before role-based redirection completes.
  if (!allowedRoles.includes(user.role)) {
    return (
      <div className="p-8 text-sm text-muted-foreground">Redirecting...</div>
    );
  }

  return (
    <SidebarProvider defaultOpen={true}>
      <AppSidebar unread={unread} />

      <SidebarInset className="min-w-0">
        {/* Responsive workspace header */}
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-4">
          <SidebarTrigger />

          <div className="h-4 w-px bg-border" />

          <span className="text-sm font-semibold tracking-tight">CCMMS</span>

          {unread > 0 && (
            <Badge variant="destructive" className="ml-auto md:hidden">
              {unread}
            </Badge>
          )}
        </header>

        {/* Main workspace */}
        <div className="mx-auto w-full max-w-6xl flex-1 p-4 md:p-8">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
