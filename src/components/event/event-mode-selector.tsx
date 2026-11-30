"use client";

import { Building2, Globe } from "lucide-react";
import styles from "./event.module.css";

type EventModeSelectorProps = {
  isOnline: boolean;
  onChange: (isOnline: boolean) => void;
};

/** Two-button toggle to pick between offline and online event mode. */
export function EventModeSelector({ isOnline, onChange }: EventModeSelectorProps) {
  return (
    <div className={styles.formGroup}>
      <span className={styles.formLabel}>Jenis Kegiatan</span>
      <div className={styles.modeToggleGroup} role="group" aria-label="Jenis kegiatan event">
        <button
          type="button"
          className={`${styles.modeToggleBtn} ${!isOnline ? styles.modeToggleBtnActive : ""}`}
          aria-pressed={!isOnline}
          onClick={() => onChange(false)}
        >
          <Building2 size={16} aria-hidden="true" />
          <span>Kegiatan Offline</span>
        </button>
        <button
          type="button"
          className={`${styles.modeToggleBtn} ${isOnline ? styles.modeToggleBtnActive : ""}`}
          aria-pressed={isOnline}
          onClick={() => onChange(true)}
        >
          <Globe size={16} aria-hidden="true" />
          <span>Kegiatan Online</span>
        </button>
      </div>
    </div>
  );
}
