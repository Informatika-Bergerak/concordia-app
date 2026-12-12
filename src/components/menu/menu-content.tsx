"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  CalendarDays,
  Heart,
  Home,
  MessageCircle,
  Plus,
  ShoppingCart,
  Users,
  UsersRound,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { RoleBadge } from "@/components/ui/role-badge";
import { getStaffSections } from "./menu-config";
import type { Role, UserType } from "@/generated/prisma/enums";
import type { NavigationBadgeCounts } from "@/modules/navigation/badges";
import { signOut } from "next-auth/react";
import styles from "./menu-content.module.css";

type MenuUser = {
  name: string;
  fotoProfil: string | null;
  role: Role;
  userType: UserType | null;
};

type MenuContentProps = {
  user: MenuUser;
  badgeCounts: NavigationBadgeCounts;
  onNavigate?: () => void;
};

const tiles = [
  { href: "/beranda", label: "Home", Icon: Home },
  { href: "/teman", label: "Friends", Icon: Users },
  { href: "/grup", label: "Group", Icon: UsersRound },
  { href: "/chat", label: "Chat", Icon: MessageCircle },
  { href: "/notifikasi", label: "Notifikasi", Icon: Bell },
  { href: "/disukai", label: "Like", Icon: Heart },
  { href: "/event", label: "Event", Icon: CalendarDays },
  { href: "/marketplace", label: "Marketplace", Icon: ShoppingCart },
] as const;

const helpLinks = [
  { href: "/bantuan/ketentuan", label: "Term And Policies" },
  { href: "/bantuan/dukungan", label: "Support" },
  { href: "/bantuan/bug", label: "Report Bug" },
] as const;

const settingLinks = [
  { href: "/pengaturan", label: "Setting" },
  { href: "/privasi", label: "Privacy Centre" },
  { href: "/tentang", label: "About" },
] as const;

function Accordion({
  title,
  links,
  pathname,
  onNavigate,
  defaultOpen = true,
}: {
  title: string;
  links: ReadonlyArray<{ href: string; label: string }>;
  pathname: string;
  onNavigate?: () => void;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div>
      <button
        type="button"
        className={styles.accordionHeader}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span>{title}</span>
        <ChevronUp
          size={18}
          className={`${styles.accordionChevron} ${open ? "" : styles.accordionChevronOpen}`}
        />
      </button>
      {open && (
        <div className={styles.accordionBody}>
          {links.map(({ href, label }) => {
            const active = pathname === href || (href !== "/admin" && pathname.startsWith(`${href}/`));
            return (
              <Link
                key={href}
                href={href}
                className={`${styles.accordionLink} ${active ? `${styles.accordionLinkActive} active` : ""}`}
                onClick={onNavigate}
              >
                {label}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function MenuContent({ user, badgeCounts, onNavigate }: MenuContentProps) {
  const pathname = usePathname();
  const [showAllMenuItems, setShowAllMenuItems] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const staffSections = getStaffSections(user.role);

  useEffect(() => {
    if (!profileMenuOpen) return;
    function handleClose(e: MouseEvent | KeyboardEvent) {
      if (e instanceof KeyboardEvent) {
        if (e.key === "Escape") setProfileMenuOpen(false);
        return;
      }
      if (!profileMenuRef.current?.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClose);
    document.addEventListener("keydown", handleClose);
    return () => {
      document.removeEventListener("mousedown", handleClose);
      document.removeEventListener("keydown", handleClose);
    };
  }, [profileMenuOpen]);

  function handleLogout() {
    setProfileMenuOpen(false);
    onNavigate?.();
    signOut({ redirectTo: "/login" });
  }

  return (
    <div className={styles.menuContent}>
      {/* Profile card */}
      <div className={styles.profileCard}>
        <Avatar name={user.name} src={user.fotoProfil} size={44} />
        <div className={styles.profileInfo}>
          <div className={styles.profileName}>{user.name}</div>
          <RoleBadge role={user.role} userType={user.userType} hideStudent={false} />
        </div>
        <div ref={profileMenuRef} className={styles.profileMenuWrap}>
          <button
            type="button"
            className={styles.profileChevron}
            aria-label="Menu profil"
            aria-expanded={profileMenuOpen}
            aria-haspopup="menu"
            onClick={() => setProfileMenuOpen((v) => !v)}
          >
            <ChevronDown
              size={18}
              className={`${styles.profileChevronIcon} ${profileMenuOpen ? styles.profileChevronOpen : ""}`}
            />
          </button>
          {profileMenuOpen && (
            <div role="menu" className={styles.profileMenu}>
              <Link
                href="/profil"
                role="menuitem"
                className={styles.profileMenuItem}
                onClick={() => {
                  setProfileMenuOpen(false);
                  onNavigate?.();
                }}
              >
                Detail Profile
              </Link>
              <Link
                href="/change-password"
                role="menuitem"
                className={styles.profileMenuItem}
                onClick={() => {
                  setProfileMenuOpen(false);
                  onNavigate?.();
                }}
              >
                Ubah Kata Sandi
              </Link>
              <button
                type="button"
                role="menuitem"
                className={`${styles.profileMenuItem} ${styles.profileMenuLogout}`}
                onClick={handleLogout}
              >
                Log Out
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Create post */}
      <Link href="/beranda" className={styles.createPost} onClick={onNavigate}>
        <span className={styles.createPostIcon}>
          <Plus size={18} />
        </span>
        Buat Postingan
      </Link>

      {/* Navigation */}
      <div className={styles.menuList}>
        {tiles.map(({ href, label, Icon }, index) => {
          const active = pathname === href || pathname.startsWith(href + "/");
          const optional = index >= 5;
          const count = href === "/notifikasi" ? badgeCounts.notifications : href === "/teman" ? badgeCounts.friends : href === "/grup" ? badgeCounts.groups : href === "/chat" ? badgeCounts.chat : 0;
          return (
            <Link
              key={href}
              href={href}
              className={`${styles.menuItem} ${active ? styles.menuItemActive : ""} ${optional ? styles.menuItemOptional : ""} ${showAllMenuItems ? styles.menuItemVisible : ""}`}
              onClick={onNavigate}
            >
              <span className={styles.menuItemIcon}>
                <Icon size={20} />
              </span>
              {label}
              {count > 0 && (
                <span className={styles.notificationCount} aria-label={`${count > 99 ? "99+" : count} belum dibaca`}>
                  {count > 99 ? "99+" : count}
                </span>
              )}
            </Link>
          );
        })}
        <Link
          href="/laporan"
          className={`${styles.menuItem} ${styles.reportItem} ${showAllMenuItems ? styles.menuItemVisible : ""}`}
          onClick={onNavigate}
        >
          <span className={styles.menuItemIcon}>
            <AlertTriangle size={20} />
          </span>
          <span className={styles.reportTitle}>Report A Problem</span>
          <span className={styles.reportDescription}>
            Laporkan Masalah Yang Sedang terjadi.
          </span>
        </Link>
      </div>

      <button
        type="button"
        className={styles.seeMore}
        onClick={() => setShowAllMenuItems((show) => !show)}
        aria-expanded={showAllMenuItems}
      >
        {showAllMenuItems ? "Lihat lebih sedikit" : "Lihat selengkapnya"}
      </button>

      {staffSections.length > 0 && (
        <>
          <hr className={styles.divider} />
          {staffSections.map((section) => (
            <Accordion
              key={section.title}
              title={section.title}
              links={section.links}
              pathname={pathname}
              onNavigate={onNavigate}
              defaultOpen
            />
          ))}
        </>
      )}

      <hr className={styles.divider} />

      {/* Help and support */}
      <Accordion
        title="Help and support"
        links={helpLinks}
        pathname={pathname}
        onNavigate={onNavigate}
      />

      {/* Setting and privacy */}
      <Accordion
        title="Setting and privacy"
        links={settingLinks}
        pathname={pathname}
        onNavigate={onNavigate}
      />
    </div>
  );
}
