"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, Clock, MessageCircle, UserCheck, UserPlus, UserX } from "lucide-react";
import {
  acceptFriendRequestAction,
  removeFriendAction,
  sendFriendRequestAction,
} from "@/modules/friends/actions";
import type { FriendRelation } from "@/modules/friends/types";
import styles from "./profile-page.module.css";

type ProfileActionsProps = {
  userId: number;
  userName: string;
  initialRelation: FriendRelation;
  initialRequestId: number | null;
};

export function ProfileActions({
  userId,
  userName,
  initialRelation,
  initialRequestId,
}: ProfileActionsProps) {
  const [relation, setRelation] = useState<FriendRelation>(initialRelation);
  const [requestId, setRequestId] = useState<number | null>(initialRequestId);
  const [menuOpen, setMenuOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const menuWrapRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    setRelation(initialRelation);
    setRequestId(initialRequestId);
  }, [initialRelation, initialRequestId]);

  useEffect(() => {
    if (!menuOpen) return;
    function handleClose(e: MouseEvent | KeyboardEvent) {
      if (e instanceof KeyboardEvent && e.key !== "Escape") return;
      if (e instanceof MouseEvent && menuWrapRef.current?.contains(e.target as Node)) return;
      setMenuOpen(false);
    }
    document.addEventListener("mousedown", handleClose);
    document.addEventListener("keydown", handleClose);
    return () => {
      document.removeEventListener("mousedown", handleClose);
      document.removeEventListener("keydown", handleClose);
    };
  }, [menuOpen]);

  function handleAddFriend() {
    setError(null);
    startTransition(async () => {
      const result = await sendFriendRequestAction({ userId });
      if (result.ok) {
        setRelation("PENDING_SENT");
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  function handleAcceptFriend() {
    if (!requestId) return;
    setError(null);
    startTransition(async () => {
      const result = await acceptFriendRequestAction({ requestId });
      if (result.ok) {
        setRelation("FRIENDS");
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  function handleRemoveFriend() {
    setMenuOpen(false);
    setError(null);
    startTransition(async () => {
      const result = await removeFriendAction({ userId });
      if (result.ok) {
        setRelation("NONE");
        setRequestId(null);
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  const messageHref = `/chat?to=${userId}`;

  if (relation === "FRIENDS") {
    return (
      <div className={styles.actionsWrap}>
        <div className={styles.actionRow}>
          <div ref={menuWrapRef} className={styles.friendMenuWrap}>
            <button
              type="button"
              className={styles.friendsBtn}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              disabled={isPending}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <UserCheck size={16} aria-hidden="true" />
              <span>{isPending ? "Memproses..." : "Teman"}</span>
              <ChevronDown size={15} aria-hidden="true" />
            </button>

            {menuOpen && (
              <div role="menu" className={styles.friendsMenu} aria-label={`Opsi pertemanan ${userName}`}>
                <button
                  type="button"
                  role="menuitem"
                  className={styles.friendsMenuDanger}
                  disabled={isPending}
                  onClick={handleRemoveFriend}
                >
                  <UserX size={16} aria-hidden="true" />
                  <span>Hapus Pertemanan</span>
                </button>
              </div>
            )}
          </div>

          <Link href={messageHref} className={styles.messagePrimaryBtn} aria-label={`Kirim pesan ke ${userName}`}>
            <MessageCircle size={16} aria-hidden="true" />
            <span>Kirim Pesan</span>
          </Link>
        </div>
        {error && <p className={styles.actionError} role="alert">{error}</p>}
      </div>
    );
  }

  return (
    <div className={styles.actionsWrap}>
      <div className={styles.actionRow}>
        <Link href={messageHref} className={styles.messageBtn} aria-label={`Kirim pesan ke ${userName}`}>
          <MessageCircle size={16} aria-hidden="true" />
          <span>Kirim Pesan</span>
        </Link>

        {relation === "NONE" && (
          <button
            type="button"
            className={styles.addFriendBtn}
            disabled={isPending}
            onClick={handleAddFriend}
          >
            <UserPlus size={16} aria-hidden="true" />
            <span>{isPending ? "Mengirim..." : "Add Friend"}</span>
          </button>
        )}

        {relation === "PENDING_SENT" && (
          <button type="button" className={styles.requestedBtn} disabled aria-label="Permintaan pertemanan terkirim">
            <Clock size={16} aria-hidden="true" />
            <span>Requested</span>
          </button>
        )}

        {relation === "PENDING_RECEIVED" && (
          <button
            type="button"
            className={styles.acceptFriendBtn}
            disabled={isPending || !requestId}
            onClick={handleAcceptFriend}
          >
            <UserCheck size={16} aria-hidden="true" />
            <span>{isPending ? "Memproses..." : "Terima Pertemanan"}</span>
          </button>
        )}
      </div>
      {error && <p className={styles.actionError} role="alert">{error}</p>}
    </div>
  );
}
