"use client";

import { useRef, useState, useTransition, useEffect } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MoreVertical } from "lucide-react";
import { toggleProfilePrivacyAction } from "@/app/(user)/profil/actions";
import { EditProfileForm, type EditProfileUser } from "./edit-profile-form";
import styles from "./profile-menu.module.css";

export function ProfileMenu({
  isProfilePrivate,
  editUser,
}: {
  isProfilePrivate: boolean;
  editUser?: EditProfileUser;
}) {
  const [open, setOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [isPrivate, setIsPrivate] = useState(isProfilePrivate);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();

  // Close on outside click / Escape
  useEffect(() => {
    if (!open) return;
    function handler(e: MouseEvent | KeyboardEvent) {
      if (e instanceof KeyboardEvent && e.key !== "Escape") return;
      if (e instanceof MouseEvent && ref.current?.contains(e.target as Node)) return;
      setOpen(false);
    }
    document.addEventListener("mousedown", handler);
    document.addEventListener("keydown", handler);
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("keydown", handler);
    };
  }, [open]);

  function handlePrivacyToggle() {
    setOpen(false);
    setError(null);
    startTransition(async () => {
      const result = await toggleProfilePrivacyAction();
      if (result.ok) {
        setIsPrivate(result.isPrivate);
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <div ref={ref} className={styles.wrap}>
      <button
        type="button"
        className={styles.trigger}
        aria-label="Opsi profil"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
      >
        <MoreVertical size={26} aria-hidden="true" />
      </button>

      {open && (
        <div role="menu" className={styles.menu}>
          <Link
            href="/profil/ubah"
            role="menuitem"
            className={styles.item}
            onClick={(e) => {
              setOpen(false);
              if (editUser && window.matchMedia("(min-width: 768px)").matches) {
                e.preventDefault();
                setEditOpen(true);
              }
            }}
          >
            Set Up Profile
          </Link>
          <button
            type="button"
            role="menuitem"
            className={styles.item}
            disabled={isPending}
            onClick={handlePrivacyToggle}
          >
            {isPending ? "Menyimpan…" : isPrivate ? "Set Profile Public" : "Set Profile Private"}
          </button>
        </div>
      )}

      {error && <p className={styles.error} role="alert">{error}</p>}

      {editOpen && editUser &&
        createPortal(
          <EditProfileForm user={editUser} mode="modal" onClose={() => setEditOpen(false)} />,
          document.body,
        )}
    </div>
  );
}
