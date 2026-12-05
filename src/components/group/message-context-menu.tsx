"use client";

import { useEffect, useRef } from "react";
import { Edit2, Reply, Trash2 } from "lucide-react";
import styles from "./group.module.css";

type Props = {
  onReply: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onClose: () => void;
};

export function MessageContextMenu({ onReply, onEdit, onDelete, onClose }: Props) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [onClose]);

  return (
    <div className={styles.contextMenu} ref={menuRef}>
      <button type="button" className={styles.menuItem} onClick={() => { onReply(); onClose(); }}>
        <Reply size={16} />
        Balas Chat
      </button>
      {onEdit && <button type="button" className={`${styles.menuItem} ${styles.editItem}`} onClick={() => { onEdit(); onClose(); }}>
        <Edit2 size={16} />
        Edit Pesan
      </button>}
      {onDelete && <button type="button" className={`${styles.menuItem} ${styles.deleteItem}`} onClick={() => { onDelete(); onClose(); }}>
        <Trash2 size={16} />
        Hapus Pesan
      </button>}
    </div>
  );
}
