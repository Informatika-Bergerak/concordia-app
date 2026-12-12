"use client";

import { useState, useCallback, useEffect, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { TopBar } from "./top-bar";
import { MenuContent } from "@/components/menu/menu-content";
import { RightSidebar } from "./right-sidebar";
import { ChatDock } from "./chat-dock";
import { useXStickyNav } from "./x-sticky-sidebar";
import { useRealtimeRefresh } from "@/lib/realtime/use-realtime";
import type { Role, UserType } from "@/generated/prisma/enums";
import type { FriendPerson } from "@/modules/friends/types";
import type { NavigationBadgeCounts } from "@/modules/navigation/badges";
import styles from "./mobile-shell.module.css";

type ShellUser = {
  name: string;
  fotoProfil: string | null;
  role: Role;
  userType: UserType | null;
};

type ShellPerson = Pick<FriendPerson, "id" | "name" | "fotoProfil" | "relation">;

type MobileShellProps = {
  user: ShellUser;
  people: ShellPerson[];
  badgeCounts: NavigationBadgeCounts;
  children: ReactNode;
};

export function MobileShell({ user, people, badgeCounts, children }: MobileShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pathname = usePathname();
  const isBerandaRoute = pathname === "/beranda";
  const isProfileRoute = pathname === "/profil" || pathname.startsWith("/profil/");
  const isSearchRoute = pathname === "/search";
  const isGroupChatRoute = /^\/grup\/\d+$/.test(pathname);
  const isDirectChatRoute =
    pathname === "/chat/baru" || /^\/chat\/\d+$/.test(pathname) || /^\/chat\/marketplace\/\d+$/.test(pathname);
  const isChatStage = isGroupChatRoute || isDirectChatRoute;
  const showTopBar = !isProfileRoute && !isSearchRoute;
  const stageRef = useRef<HTMLDivElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const rightSidebarRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useRealtimeRefresh([], {
    includeUser: true,
    types: ["report.", "event.moderation", "notification.", "dm.", "chat.", "friend.", "group.joinRequest."],
  });
  useXStickyNav(sidebarRef, stageRef, 16, `${showTopBar}-${isChatStage}`);
  useXStickyNav(rightSidebarRef, stageRef, 16, `${showTopBar}-${isChatStage}-${isBerandaRoute}`);

  const openDrawer = useCallback(() => {
    setDrawerOpen(true);
  }, []);

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
  }, []);

  // Focus trap & Escape key
  useEffect(() => {
    if (!drawerOpen) return;

    // Lock body scroll
    const scrollY = window.scrollY;
    document.body.style.overflow = "hidden";
    document.body.style.position = "fixed";
    document.body.style.top = `-${scrollY}px`;
    document.body.style.width = "100%";

    // Focus drawer
    drawerRef.current?.focus();

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        closeDrawer();
        return;
      }

      // Focus trap
      if (e.key === "Tab" && drawerRef.current) {
        const focusable = drawerRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
      document.body.style.position = "";
      document.body.style.top = "";
      document.body.style.width = "";
      window.scrollTo(0, scrollY);
    };
  }, [drawerOpen, closeDrawer]);

  // Store trigger ref for focus return
  const handleMenuToggle = useCallback(() => {
    triggerRef.current = document.activeElement as HTMLButtonElement;
    openDrawer();
  }, [openDrawer]);

  // Return focus to trigger on close
  useEffect(() => {
    if (!drawerOpen && triggerRef.current) {
      triggerRef.current.focus();
      triggerRef.current = null;
    }
  }, [drawerOpen]);

  return (
    <div ref={stageRef} className={`${styles.stage} ${isChatStage ? styles.chatStage : ""}`}>
      {showTopBar && (
        <TopBar
          userName={user.name}
          userPhoto={user.fotoProfil}
          badgeCounts={badgeCounts}
          onMenuToggle={handleMenuToggle}
        />
      )}

      <div className={styles.body}>
        {/* Desktop sidebar */}
        <aside ref={sidebarRef} className={styles.sidebar} aria-label="Menu">
          <MenuContent user={user} badgeCounts={badgeCounts} />
        </aside>

        {/* Main content */}
        <div className={styles.main}>
          <main className={styles.content}>{children}</main>
        </div>

        {isBerandaRoute && <ChatDock people={people} />}

        {isBerandaRoute && (
          <div ref={rightSidebarRef} className={styles.rightSidebar}>
            <RightSidebar people={people} />
          </div>
        )}
      </div>

      {/* Mobile drawer overlay */}
      <div
        className={`${styles.overlay} ${drawerOpen ? styles.overlayOpen : ""}`}
        onClick={closeDrawer}
        aria-hidden="true"
      />

      {/* Mobile drawer */}
      <div
        ref={drawerRef}
        className={`${styles.drawer} ${drawerOpen ? styles.drawerOpen : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        tabIndex={-1}
      >
        <MenuContent user={user} badgeCounts={badgeCounts} onNavigate={closeDrawer} />
      </div>
    </div>
  );
}