"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  CalendarDays,
  Home,
  Menu,
  MessageCircle,
  Search,
  ShoppingCart,
  UsersRound,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import type { NavigationBadgeCounts } from "@/modules/navigation/badges";
import styles from "./top-bar.module.css";

const tabs = [
  { href: "/beranda", label: "Home", Icon: Home },
  { href: "/grup", label: "Grup", Icon: UsersRound },
  { href: "/chat", label: "Chat", Icon: MessageCircle },
  { href: "/event", label: "Event", Icon: CalendarDays },
  { href: "/marketplace", label: "Marketplace", Icon: ShoppingCart },
] as const;

type TopBarProps = {
  userName: string;
  userPhoto?: string | null;
  badgeCounts: NavigationBadgeCounts;
  onMenuToggle?: () => void;
};

export function TopBar({ userName, userPhoto, badgeCounts, onMenuToggle }: TopBarProps) {
  const pathname = usePathname();

  return (
    <header className={styles.bar}>
      <div className={styles.row}>
        <button
          type="button"
          className={styles.menuBtn}
          onClick={onMenuToggle}
          aria-label="Buka menu"
        >
          <Menu size={26} />
        </button>

        <div className={styles.leftArea}>
          <Link href="/beranda" className={styles.brand}>
            Concordia
          </Link>
        </div>

        {/* Desktop inline tabs */}
        <nav className={styles.desktopTabs} aria-label="Navigasi utama">
          {tabs.map(({ href, label, Icon }) => {
            const active = pathname === href || pathname.startsWith(href + "/");
            const count = href === "/grup" ? badgeCounts.groups : href === "/chat" ? badgeCounts.chat : 0;
            return (
              <Link
                key={href}
                href={href}
                title={label}
                aria-label={count > 0 ? `${label}, ${count > 99 ? "99+" : count} belum dibaca` : label}
                aria-current={active ? "page" : undefined}
                className={active ? styles.tabActive : styles.tab}
              >
                <Icon size={21} />
                {count > 0 && <span className={styles.tabBadge}>{count > 99 ? "99+" : count}</span>}
              </Link>
            );
          })}
        </nav>

        <div className={styles.actions}>
          <Link href="/search" className={styles.desktopSearch}>
            <Search size={16} className={styles.desktopSearchIcon} />
            <span>Cari...</span>
          </Link>
          <Link href="/search" aria-label="Cari" className={`${styles.round} ${styles.mobileSearch}`}>
            <Search size={16} />
          </Link>
          <Link
            href="/notifikasi"
            aria-label={
              badgeCounts.notifications > 0
                ? `Notifikasi, ${badgeCounts.notifications} belum dibaca`
                : "Notifikasi"
            }
            className={`${styles.round} ${styles.notificationBtn}`}
          >
            <Bell size={18} />
            {badgeCounts.notifications > 0 && (
              <span className={styles.notificationBadge}>
                {badgeCounts.notifications > 99 ? "99+" : badgeCounts.notifications}
              </span>
            )}
          </Link>
          <Link href="/profil" aria-label="Profil" className={styles.profileLink}>
            <Avatar name={userName} src={userPhoto} size={30} />
          </Link>
        </div>
      </div>

      {/* Mobile & tablet bottom tabs */}
      <nav className={styles.tabs} aria-label="Navigasi utama">
        {tabs.map(({ href, label, Icon }) => {
          const active = pathname === href || pathname.startsWith(href + "/");
          const count = href === "/grup" ? badgeCounts.groups : href === "/chat" ? badgeCounts.chat : 0;
          return (
            <Link
              key={href}
              href={href}
              aria-label={count > 0 ? `${label}, ${count > 99 ? "99+" : count} belum dibaca` : label}
              aria-current={active ? "page" : undefined}
              className={active ? styles.tabActive : styles.tab}
            >
              <Icon size={24} />
              {count > 0 && <span className={styles.tabBadge}>{count > 99 ? "99+" : count}</span>}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
