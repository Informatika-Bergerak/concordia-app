"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Heart, Loader2, X } from "lucide-react";
import type { Role, UserType } from "@/generated/prisma/enums";
import { Avatar } from "@/components/ui/avatar";
import { RoleBadge } from "@/components/ui/role-badge";
import { togglePostLikeAction } from "@/modules/forum/actions";
import styles from "./post-card.module.css";

type LikerItem = {
  id: number;
  name: string;
  username: string;
  fotoProfil: string | null;
  jurusan: string | null;
  role: Role;
  userType: UserType | null;
};

const LONG_PRESS_MS = 450;
const MOVE_TOLERANCE_PX = 10;

export function PostLikeButton({
  postId,
  initialLiked,
  initialCount,
}: {
  postId: number;
  initialLiked: boolean;
  initialCount: number;
}) {
  const [liked, setLiked] = useState(initialLiked);
  const [count, setCount] = useState(initialCount);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const [likersOpen, setLikersOpen] = useState(false);
  const [likers, setLikers] = useState<LikerItem[]>([]);
  const [likersLoading, setLikersLoading] = useState(false);
  const [likersError, setLikersError] = useState<string | null>(null);

  const pressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const startPointRef = useRef<{ x: number; y: number } | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setLiked(initialLiked);
    setCount(initialCount);
  }, [initialLiked, initialCount]);

  const clearLongPressTimer = useCallback(() => {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    startPointRef.current = null;
  }, []);

  useEffect(() => {
    return () => clearLongPressTimer();
  }, [clearLongPressTimer]);

  const fetchLikers = useCallback(
    async (signal?: AbortSignal) => {
      setLikersLoading(true);
      setLikersError(null);
      try {
        const response = await fetch(`/api/forum/posts/${postId}/likes`, {
          cache: "no-store",
          signal,
        });
        if (!response.ok) {
          throw new Error("Gagal memuat daftar penyuka.");
        }
        const data = (await response.json()) as { likers?: LikerItem[] };
        setLikers(Array.isArray(data.likers) ? data.likers : []);
      } catch (fetchError) {
        if (fetchError instanceof Error && fetchError.name === "AbortError") return;
        setLikersError("Gagal memuat daftar penyuka. Coba lagi.");
      } finally {
        setLikersLoading(false);
      }
    },
    [postId],
  );

  useEffect(() => {
    if (!likersOpen) return;

    const controller = new AbortController();
    void fetchLikers(controller.signal);

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.setTimeout(() => closeButtonRef.current?.focus(), 0);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setLikersOpen(false);
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      controller.abort();
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [likersOpen, count, fetchLikers]);

  function openLikersModal() {
    setLikersOpen(true);
  }

  function handlePointerDown(event: React.PointerEvent<HTMLButtonElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    clearLongPressTimer();
    longPressTriggeredRef.current = false;
    startPointRef.current = { x: event.clientX, y: event.clientY };

    pressTimerRef.current = window.setTimeout(() => {
      pressTimerRef.current = null;
      startPointRef.current = null;
      longPressTriggeredRef.current = true;
      openLikersModal();
    }, LONG_PRESS_MS);
  }

  function handlePointerMove(event: React.PointerEvent<HTMLButtonElement>) {
    if (!startPointRef.current) return;
    const distance = Math.hypot(
      event.clientX - startPointRef.current.x,
      event.clientY - startPointRef.current.y,
    );
    if (distance > MOVE_TOLERANCE_PX) {
      clearLongPressTimer();
    }
  }

  function onToggleLike() {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }
    if (pending) return;

    const previous = { liked, count };
    setError(null);
    setLiked(!liked);
    setCount(Math.max(0, count + (liked ? -1 : 1)));

    startTransition(async () => {
      try {
        const result = await togglePostLikeAction({ postId });
        if (!result.ok) {
          setLiked(previous.liked);
          setCount(previous.count);
          setError(result.error);
          return;
        }

        setLiked(result.liked);
        setCount(result.count);
      } catch {
        setLiked(previous.liked);
        setCount(previous.count);
        setError("Gagal memperbarui like, coba lagi");
      }
    });
  }

  return (
    <div className={styles.likeWrap}>
      <div className={styles.likeControls}>
        <button
          type="button"
          className={`${styles.likeButton} ${liked ? styles.likeButtonOn : ""}`}
          aria-label={liked ? "Hapus like dari postingan (tekan lama untuk lihat daftar penyuka)" : "Sukai postingan (tekan lama untuk lihat daftar penyuka)"}
          aria-pressed={liked}
          disabled={pending}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={clearLongPressTimer}
          onPointerCancel={clearLongPressTimer}
          onPointerLeave={clearLongPressTimer}
          onContextMenu={(event) => {
            if (longPressTriggeredRef.current || pressTimerRef.current !== null) {
              event.preventDefault();
            }
          }}
          onClick={onToggleLike}
        >
          <Heart size={20} fill={liked ? "currentColor" : "none"} aria-hidden="true" />
        </button>

        <button
          type="button"
          className={`${styles.likeCountButton} ${liked ? styles.likeButtonOn : ""}`}
          aria-label={`Lihat ${count} orang yang menyukai postingan ini`}
          onClick={openLikersModal}
        >
          {count}
        </button>
      </div>

      {error && <p className={styles.likeError} role="alert">{error}</p>}

      {likersOpen && (
        <div
          className={styles.likersOverlay}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setLikersOpen(false);
          }}
        >
          <div
            className={styles.likersModal}
            role="dialog"
            aria-modal="true"
            aria-label="Daftar orang yang menyukai postingan"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className={styles.likersHeader}>
              <div className={styles.likersTitleGroup}>
                <span className={styles.likersTitleIcon} aria-hidden="true">
                  <Heart size={16} fill="currentColor" />
                </span>
                <h2>Disukai oleh</h2>
                <span className={styles.likersCountBadge}>{likersLoading ? count : likers.length}</span>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                className={styles.likersCloseButton}
                onClick={() => setLikersOpen(false)}
                aria-label="Tutup daftar penyuka"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className={styles.likersBody}>
              {likersLoading ? (
                <div className={styles.likersState}>
                  <Loader2 size={20} className={styles.likersSpinner} aria-hidden="true" />
                  <span>Memuat daftar penyuka...</span>
                </div>
              ) : likersError ? (
                <div className={styles.likersState}>
                  <p className={styles.likersErrorText}>{likersError}</p>
                  <button
                    type="button"
                    className={styles.likersRetryButton}
                    onClick={() => void fetchLikers()}
                  >
                    Coba lagi
                  </button>
                </div>
              ) : likers.length === 0 ? (
                <div className={styles.likersState}>
                  <span>Belum ada yang menyukai postingan ini.</span>
                </div>
              ) : (
                <ul className={styles.likersList}>
                  {likers.map((liker) => {
                    const subtitle = liker.jurusan
                      ? `${liker.userType === "DOSEN" ? "Dosen" : "Mahasiswa"} ${liker.jurusan}`
                      : `@${liker.username}`;
                    return (
                      <li key={liker.id}>
                        <Link
                          href={`/profil/${liker.id}`}
                          className={styles.likerRow}
                          onClick={() => setLikersOpen(false)}
                        >
                          {liker.fotoProfil ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={liker.fotoProfil}
                              alt={`Foto profil ${liker.name}`}
                              className={styles.likerAvatarImage}
                            />
                          ) : (
                            <Avatar name={liker.name} size={38} />
                          )}
                          <div className={styles.likerInfo}>
                            <div className={styles.likerNameRow}>
                              <strong>{liker.name}</strong>
                              <RoleBadge role={liker.role} userType={liker.userType} />
                            </div>
                            <span>{subtitle}</span>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
