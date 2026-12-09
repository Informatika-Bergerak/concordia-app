"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronUp,
  MessageCircleMore,
  Plus,
  Search,
  ShoppingBag,
  Users,
  X,
} from "lucide-react";
import { ListingPhoto } from "@/components/marketplace/listing-photo";
import { Avatar } from "@/components/ui/avatar";
import { useRealtimeRefresh } from "@/lib/realtime/use-realtime";
import { searchChatUsersAction } from "@/modules/chat/actions";
import { formatChatTimestamp, parseDirectReply } from "@/modules/chat/rules";
import type { ChatUserCandidate, DirectConversationSummary } from "@/modules/chat/types";
import { AVAILABILITY_LABELS } from "@/modules/marketplace/constants";
import type { ConversationSummary } from "@/modules/marketplace/engagement-types";
import { formatRupiah } from "@/modules/marketplace/format";
import styles from "./chat.module.css";

export type ChatGroupSummary = {
  id: number;
  name: string;
  photo: string | null;
  memberCount: number;
  createdAt: string;
  lastMessage: {
    content: string;
    senderName: string;
    createdAt: string;
  } | null;
};

type ChatHubProps = {
  groups: ChatGroupSummary[];
  conversations: DirectConversationSummary[];
  marketplaceConversations: ConversationSummary[];
  showMarketplace: boolean;
  initialCandidates: ChatUserCandidate[];
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || name.slice(0, 1).toUpperCase();
}

function formatGroupPreview(lastMessage: ChatGroupSummary["lastMessage"]): string {
  if (!lastMessage) return "Belum ada pesan";
  const { body } = parseDirectReply(lastMessage.content);
  const text = body.trim().replace(/\s+/g, " ") || "Mengirim media";
  return `${lastMessage.senderName}: ${text}`;
}

export function ChatHub({
  groups,
  conversations,
  marketplaceConversations,
  showMarketplace,
  initialCandidates,
}: ChatHubProps) {
  const [query, setQuery] = useState("");
  const [groupsHidden, setGroupsHidden] = useState(false);
  const [personalHidden, setPersonalHidden] = useState(false);
  const [marketplaceHidden, setMarketplaceHidden] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [userQuery, setUserQuery] = useState("");
  const [candidates, setCandidates] = useState<ChatUserCandidate[]>(initialCandidates);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const modalInputRef = useRef<HTMLInputElement>(null);

  useRealtimeRefresh([], { includeUser: true, types: ["dm.", "chat."] });

  useEffect(() => {
    setCandidates(initialCandidates);
  }, [initialCandidates]);

  useEffect(() => {
    if (!modalOpen) return;
    window.setTimeout(() => modalInputRef.current?.focus(), 0);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setModalOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [modalOpen]);

  useEffect(() => {
    if (!modalOpen) return;
    const trimmed = userQuery.trim();
    if (!trimmed) {
      setCandidates(initialCandidates);
      setSearchingUsers(false);
      return;
    }

    let cancelled = false;
    setSearchingUsers(true);
    const timer = window.setTimeout(async () => {
      try {
        const result = await searchChatUsersAction(trimmed);
        if (!cancelled) setCandidates(result);
      } finally {
        if (!cancelled) setSearchingUsers(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [modalOpen, userQuery, initialCandidates]);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredGroups = useMemo(() => {
    if (!normalizedQuery) return groups;
    return groups.filter(
      (g) =>
        g.name.toLowerCase().includes(normalizedQuery) ||
        (g.lastMessage?.content.toLowerCase().includes(normalizedQuery) ?? false) ||
        (g.lastMessage?.senderName.toLowerCase().includes(normalizedQuery) ?? false),
    );
  }, [groups, normalizedQuery]);

  const filteredConversations = useMemo(() => {
    if (!normalizedQuery) return conversations;
    return conversations.filter(
      (c) =>
        c.partner.name.toLowerCase().includes(normalizedQuery) ||
        c.partner.username.toLowerCase().includes(normalizedQuery) ||
        (c.lastMessage?.toLowerCase().includes(normalizedQuery) ?? false),
    );
  }, [conversations, normalizedQuery]);

  const filteredMarketplace = useMemo(() => {
    if (!normalizedQuery) return marketplaceConversations;
    return marketplaceConversations.filter(
      (c) =>
        c.partnerName.toLowerCase().includes(normalizedQuery) ||
        c.listing.title.toLowerCase().includes(normalizedQuery) ||
        c.lastMessage.toLowerCase().includes(normalizedQuery),
    );
  }, [marketplaceConversations, normalizedQuery]);

  const topGroups = groups.slice(0, 3);
  const totalUnread = conversations.reduce((sum, c) => sum + c.unread, 0);
  const marketplaceUnread = marketplaceConversations.reduce((sum, c) => sum + c.unread, 0);
  const showGroupsList = Boolean(normalizedQuery) || !groupsHidden;
  const showPersonalList = Boolean(normalizedQuery) || !personalHidden;
  const showMarketplaceList = Boolean(normalizedQuery) || !marketplaceHidden;

  return (
    <>
      <section className={styles.chat} aria-label="Daftar chat">
      <label className={styles.search}>
        <Search size={15} aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari Grup, Personal, atau Marketplace"
          aria-label="Cari grup, personal, atau marketplace"
        />
        <MessageCircleMore size={16} aria-hidden="true" />
      </label>

      {!normalizedQuery && topGroups.length > 0 && (
        <div className={styles.groupGrid}>
          {topGroups.map((group) => (
            <Link key={group.id} href={`/grup/${group.id}`} className={styles.groupCard}>
              <span>{group.name}</span>
              <div className={styles.groupCardFoot}>
                <span>{group.memberCount} anggota</span>
                <Users size={15} aria-hidden="true" />
              </div>
            </Link>
          ))}
        </div>
      )}

      <button
        type="button"
        className={styles.sectionHeader}
        aria-expanded={showGroupsList}
        aria-label={showGroupsList ? "Sembunyikan daftar grup" : "Tampilkan daftar grup"}
        onClick={() => setGroupsHidden((prev) => !prev)}
      >
        <span className={styles.sectionTitle}>Grup</span>
        <span className={styles.sectionHeaderRight}>
          {showGroupsList ? <ChevronUp size={18} aria-hidden="true" /> : <ChevronDown size={18} aria-hidden="true" />}
        </span>
      </button>

      {showGroupsList && (
        <div className={styles.list}>
          {filteredGroups.length > 0 ? (
            filteredGroups.map((group) => (
              <Link key={group.id} href={`/grup/${group.id}`} className={styles.chatRow}>
                <span className={styles.groupAvatar} aria-hidden="true">
                  {group.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={group.photo} alt="" />
                  ) : (
                    getInitials(group.name)
                  )}
                </span>
                <span className={styles.chatCopy}>
                  <strong>{group.name}</strong>
                  <span>{formatGroupPreview(group.lastMessage)}</span>
                </span>
                <span className={styles.meta}>
                  <time>{formatChatTimestamp(new Date(group.lastMessage?.createdAt ?? group.createdAt))}</time>
                </span>
              </Link>
            ))
          ) : (
            <div className={styles.emptyState}>
              <span>
                {normalizedQuery ? "Tidak ada grup yang cocok." : "Kamu belum bergabung di grup mana pun."}
              </span>
              {!normalizedQuery && (
                <Link href="/grup" className={styles.emptyAction}>
                  <Users size={14} aria-hidden="true" />
                  Jelajahi Grup
                </Link>
              )}
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        className={styles.sectionHeader}
        aria-expanded={showPersonalList}
        aria-label={showPersonalList ? "Sembunyikan daftar personal" : "Tampilkan daftar personal"}
        onClick={() => setPersonalHidden((prev) => !prev)}
      >
        <span className={styles.sectionTitle}>Personal</span>
        <span className={styles.sectionHeaderRight}>
          {totalUnread > 0 && <span className={styles.sectionBadge}>{totalUnread}</span>}
          {showPersonalList ? <ChevronUp size={18} aria-hidden="true" /> : <ChevronDown size={18} aria-hidden="true" />}
        </span>
      </button>

      {showPersonalList && (
        <div className={styles.list}>
          {filteredConversations.length > 0 ? (
            filteredConversations.map((conv) => (
              <Link key={conv.id} href={`/chat/${conv.id}`} className={styles.chatRow}>
                <Avatar name={conv.partner.name} src={conv.partner.fotoProfil} size={40} />
                <span className={styles.chatCopy}>
                  <strong>{conv.partner.name}</strong>
                  <span>
                    {conv.lastMessage
                      ? conv.lastMessageIsMine
                        ? `Anda: ${conv.lastMessage}`
                        : conv.lastMessage
                      : "Mulai percakapan"}
                  </span>
                </span>
                <span className={styles.meta}>
                  <time>{formatChatTimestamp(new Date(conv.lastMessageAt))}</time>
                  {conv.unread > 0 && <span className={styles.unreadBadge}>{conv.unread}</span>}
                </span>
              </Link>
            ))
          ) : (
            <div className={styles.emptyState}>
              <span>
                {normalizedQuery ? "Tidak ada obrolan pribadi yang cocok." : "Belum ada obrolan pribadi."}
              </span>
              {!normalizedQuery && (
                <button type="button" className={styles.emptyAction} onClick={() => setModalOpen(true)}>
                  <Plus size={14} aria-hidden="true" />
                  Mulai Chat Baru
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {showMarketplace && (
        <>
          <button
            type="button"
            className={styles.sectionHeader}
            aria-expanded={showMarketplaceList}
            aria-label={showMarketplaceList ? "Sembunyikan daftar marketplace" : "Tampilkan daftar marketplace"}
            onClick={() => setMarketplaceHidden((prev) => !prev)}
          >
            <span className={styles.sectionTitle}>Marketplace</span>
            <span className={styles.sectionHeaderRight}>
              {marketplaceUnread > 0 && <span className={styles.sectionBadge}>{marketplaceUnread}</span>}
              {showMarketplaceList ? (
                <ChevronUp size={18} aria-hidden="true" />
              ) : (
                <ChevronDown size={18} aria-hidden="true" />
              )}
            </span>
          </button>

          {showMarketplaceList && (
            <div className={styles.list}>
              {filteredMarketplace.length > 0 ? (
                filteredMarketplace.map((item) => (
                  <Link key={item.id} href={`/chat/marketplace/${item.id}`} className={styles.chatRow}>
                    <span className={styles.mpMediaStack}>
                      <ListingPhoto
                        src={item.listing.photoUrl}
                        alt={`Foto ${item.listing.title}`}
                        className={styles.mpThumb}
                      />
                      <span className={styles.mpPartnerBadge}>
                        <Avatar name={item.partnerName} src={item.partnerPhoto} size={20} />
                      </span>
                    </span>
                    <span className={styles.chatCopy}>
                      <strong>
                        {item.partnerName} · {item.listing.title}
                      </strong>
                      <span className={styles.mpSubRow}>
                        <span className={styles.mpPricePill}>{formatRupiah(item.listing.price)}</span>
                        {item.listing.availability !== "AVAILABLE" && (
                          <span
                            className={`${styles.mpStatusPill} ${
                              item.listing.availability === "SOLD" ? styles.mpStatusSold : ""
                            }`}
                          >
                            {AVAILABILITY_LABELS[item.listing.availability]}
                          </span>
                        )}
                        <span className={styles.mpPreviewText}>{item.lastMessage}</span>
                      </span>
                    </span>
                    <span className={styles.meta}>
                      <time>{formatChatTimestamp(new Date(item.lastMessageAt))}</time>
                      {item.unread > 0 && <span className={styles.unreadBadge}>{item.unread}</span>}
                    </span>
                  </Link>
                ))
              ) : (
                <div className={styles.emptyState}>
                  <span>
                    {normalizedQuery
                      ? "Tidak ada obrolan marketplace yang cocok."
                      : "Belum ada obrolan transaksi Marketplace."}
                  </span>
                  {!normalizedQuery && (
                    <Link href="/marketplace" className={styles.emptyAction}>
                      <ShoppingBag size={14} aria-hidden="true" />
                      Jelajahi Marketplace
                    </Link>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}

      </section>

      <div className={styles.fabDock}>
        <button
          type="button"
          className={styles.fab}
          aria-label="Mulai chat baru"
          onClick={() => setModalOpen(true)}
        >
          <Plus size={26} />
        </button>
      </div>

      {modalOpen && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-chat-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className={styles.modalCard}>
            <header className={styles.modalHeader}>
              <h2 id="new-chat-title">Mulai Chat Baru</h2>
              <button
                type="button"
                className={styles.modalClose}
                onClick={() => setModalOpen(false)}
                aria-label="Tutup"
              >
                <X size={16} />
              </button>
            </header>

            <label className={styles.modalSearch}>
              <Search size={15} aria-hidden="true" />
              <input
                ref={modalInputRef}
                type="search"
                value={userQuery}
                onChange={(e) => setUserQuery(e.target.value)}
                placeholder="Cari nama, username, atau jurusan..."
                aria-label="Cari pengguna"
              />
            </label>

            <div className={styles.modalList}>
              {searchingUsers ? (
                <div className={styles.emptyState}>Mencari pengguna...</div>
              ) : candidates.length === 0 ? (
                <div className={styles.emptyState}>Pengguna tidak ditemukan.</div>
              ) : (
                candidates.map((person) => (
                  <Link
                    key={person.id}
                    href={`/chat/baru?to=${person.id}`}
                    className={styles.candidateRow}
                    onClick={() => setModalOpen(false)}
                  >
                    <Avatar name={person.name} src={person.fotoProfil} size={38} />
                    <span className={styles.candidateCopy}>
                      <strong>{person.name}</strong>
                      <span>
                        @{person.username}
                        {person.jurusan ? ` · ${person.jurusan}` : ""}
                      </span>
                    </span>
                    {person.isFriend && <span className={styles.friendPill}>Teman</span>}
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
