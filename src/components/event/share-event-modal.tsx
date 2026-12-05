"use client";

import { useState } from "react";
import { X, Copy, Check, Send, Users } from "lucide-react";
import { shareEventToGroupsAction } from "@/modules/event/actions";
import type { EventItem } from "@/modules/event/types";
import styles from "./event.module.css";

type ShareEventModalProps = {
  event: EventItem;
  joinedGroups: { id: number; name: string }[];
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
};

/** Modal for sharing an event either by copying its link or sending its details directly to joined group chats. */
export function ShareEventModal({
  event,
  joinedGroups,
  onClose,
  onSuccess,
  onError,
}: ShareEventModalProps) {
  const isGroupEvent = event.groupId != null;
  const [copied, setCopied] = useState(false);
  const [selectedGroupIds, setSelectedGroupIds] = useState<number[]>([]);
  const [sending, setSending] = useState(false);

  const eventUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/event?event=${event.id}`
      : `/event?event=${event.id}`;

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(eventUrl);
      setCopied(true);
      onSuccess("Tautan event berhasil disalin ke clipboard!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onError("Gagal menyalin tautan event.");
    }
  }

  function toggleGroup(groupId: number) {
    setSelectedGroupIds((prev) =>
      prev.includes(groupId) ? prev.filter((id) => id !== groupId) : [...prev, groupId],
    );
  }

  function toggleSelectAll() {
    if (selectedGroupIds.length === joinedGroups.length) {
      setSelectedGroupIds([]);
    } else {
      setSelectedGroupIds(joinedGroups.map((g) => g.id));
    }
  }

  async function handleSendToGroups(targetIds: number[]) {
    if (targetIds.length === 0 || sending) return;
    setSending(true);
    try {
      const result = await shareEventToGroupsAction({
        eventId: Number(event.id),
        groupIds: targetIds,
        eventUrl,
      });
      if (!result.ok) {
        onError(result.error);
        return;
      }
      const msg = isGroupEvent
        ? `Detail event berhasil dikirim ke grup ${event.groupName || "terkait"}!`
        : `Detail event berhasil dikirim ke ${result.sentCount} grup!`;
      onSuccess(msg);
      onClose();
    } finally {
      setSending(false);
    }
  }

  return (
    <div className={styles.modalOverlay} role="dialog" aria-modal="true" aria-labelledby="share-event-title">
      <div className={styles.modalContent} style={{ maxWidth: "480px" }}>
        <div className={styles.modalHeader}>
          <h2 id="share-event-title" className={styles.modalTitle}>Bagikan Event</h2>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Tutup">
            <X size={20} />
          </button>
        </div>

        <div className={styles.shareSection}>
          <p className={styles.shareEventPreview}>{event.title}</p>

          {/* Option 1: Copy Link */}
          <div className={styles.shareBlock}>
            <span className={styles.shareLabel}>Salin Tautan</span>
            <button
              type="button"
              className={styles.btnSecondary}
              onClick={handleCopyLink}
              style={{ width: "100%", justifyContent: "center" }}
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied ? "Tautan Disalin" : "Copy Link Event"}
            </button>
          </div>

          {/* Option 2: Direct to Group */}
          <div className={styles.shareBlock}>
            <div className={styles.shareBlockHeader}>
              <span className={styles.shareLabel}>
                {isGroupEvent ? "Kirim ke Grup Event" : "Kirim ke Grup yang Diikuti"}
              </span>
              {!isGroupEvent && joinedGroups.length > 1 && (
                <button
                  type="button"
                  className={styles.shareSelectAllBtn}
                  onClick={toggleSelectAll}
                >
                  {selectedGroupIds.length === joinedGroups.length ? "Batal Pilih Semua" : "Pilih Semua"}
                </button>
              )}
            </div>

            {isGroupEvent ? (
              <div className={styles.shareTargetCard}>
                <div className={styles.shareTargetInfo}>
                  <Users size={16} color="#B80E0E" />
                  <span>{event.groupName || "Grup Terkait"}</span>
                </div>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  disabled={sending}
                  onClick={() => handleSendToGroups([event.groupId!])}
                >
                  <Send size={15} />
                  {sending ? "Mengirim..." : "Kirim ke Grup"}
                </button>
              </div>
            ) : joinedGroups.length === 0 ? (
              <p className={styles.shareEmptyText}>
                Anda belum bergabung dengan grup mana pun.
              </p>
            ) : (
              <>
                <div className={styles.shareGroupList}>
                  {joinedGroups.map((group) => {
                    const checked = selectedGroupIds.includes(group.id);
                    return (
                      <button
                        key={group.id}
                        type="button"
                        aria-pressed={checked}
                        className={`${styles.shareGroupItem} ${checked ? styles.shareGroupItemSelected : ""}`}
                        onClick={() => toggleGroup(group.id)}
                      >
                        <span className={styles.shareGroupItemInfo}>
                          <Users size={15} />
                          <span>{group.name}</span>
                        </span>
                        <span className={styles.shareGroupCheck}>
                          {checked && <Check size={14} />}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  disabled={sending || selectedGroupIds.length === 0}
                  onClick={() => handleSendToGroups(selectedGroupIds)}
                  style={{ width: "100%", justifyContent: "center" }}
                >
                  <Send size={15} />
                  {sending
                    ? "Mengirim..."
                    : `Kirim ke Grup (${selectedGroupIds.length})`}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
