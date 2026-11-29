"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { editPostAction } from "@/modules/forum/actions";
import styles from "./post-card.module.css";

const MAX_POST_LENGTH = 2000;

export function EditPostButton({ postId, currentText }: { postId: number; currentText: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(currentText);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) return;
    setText(currentText);
    setError(null);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.setTimeout(() => textareaRef.current?.focus(), 0);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, currentText]);

  function save() {
    const trimmed = text.trim();
    if (!trimmed) {
      setError("Postingan tidak boleh kosong.");
      return;
    }
    startTransition(async () => {
      const result = await editPostAction({ postId, text: trimmed });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <button type="button" className={styles.editButton} onClick={() => setOpen(true)}>
        Edit postingan
      </button>

      {open && (
        <div
          className={styles.editOverlay}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <div
            className={styles.editModal}
            role="dialog"
            aria-modal="true"
            aria-label="Edit postingan"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className={styles.editModalTitle}>Edit Postingan</div>
            <textarea
              ref={textareaRef}
              className={styles.editTextarea}
              value={text}
              onChange={(event) => { setText(event.target.value); setError(null); }}
              maxLength={MAX_POST_LENGTH}
              aria-label="Isi postingan"
              aria-invalid={Boolean(error)}
              disabled={pending}
            />
            {error && <p className={styles.editError} role="alert">{error}</p>}
            <div className={styles.editModalActions}>
              <button type="button" className={styles.editCancelButton} onClick={() => setOpen(false)} disabled={pending}>
                Batal
              </button>
              <button type="button" className={styles.editSaveButton} onClick={save} disabled={pending}>
                {pending ? "Menyimpan..." : "Simpan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
