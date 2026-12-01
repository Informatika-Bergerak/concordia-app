"use client";

import { useState } from "react";
import { MessageCircle, Minus, Send, X } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import type { FriendPerson } from "@/modules/friends/types";
import styles from "./mobile-shell.module.css";

type ChatDockProps = {
  people: Pick<FriendPerson, "id" | "name" | "fotoProfil" | "relation">[];
};

export function ChatDock({ people }: ChatDockProps) {
  const [open, setOpen] = useState(false);
  const [activePerson, setActivePerson] = useState<ChatDockProps["people"][number] | null>(null);
  const [draft, setDraft] = useState("");

  function closeChat() {
    setActivePerson(null);
    setDraft("");
  }

  return (
    <>
      {activePerson && (
        <section className={styles.chatWindow} aria-label={`Chat dengan ${activePerson.name}`}>
          <header className={styles.chatWindowHeader}>
            <div className={styles.chatContact}>
              <Avatar name={activePerson.name} src={activePerson.fotoProfil} size={34} />
              <span>
                <strong>{activePerson.name}</strong>
                <small>Chat pribadi</small>
              </span>
            </div>
            <div className={styles.chatWindowActions}>
              <button type="button" onClick={closeChat} aria-label="Minimalkan chat"><Minus size={17} /></button>
              <button type="button" onClick={closeChat} aria-label="Tutup chat"><X size={17} /></button>
            </div>
          </header>
          <div className={styles.chatWindowBody}>
            <Avatar name={activePerson.name} src={activePerson.fotoProfil} size={48} />
            <strong>{activePerson.name}</strong>
            <span>Mulai percakapan pribadi</span>
          </div>
          <form className={styles.chatWindowComposer} onSubmit={(event) => { event.preventDefault(); setDraft(""); }}>
            <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Tulis pesan..." aria-label="Tulis pesan" />
            <button type="submit" disabled={!draft.trim()} aria-label="Kirim pesan"><Send size={17} /></button>
          </form>
        </section>
      )}

      {open && !activePerson && (
        <section className={styles.chatContacts} aria-label="Kontak chat pribadi">
          <header className={styles.chatContactsHeader}>
            <strong>Chat pribadi</strong>
            <button type="button" onClick={() => setOpen(false)} aria-label="Tutup daftar chat"><X size={17} /></button>
          </header>
          <div className={styles.chatContactsList}>
            {people.length === 0 ? (
              <p className={styles.chatEmpty}>Belum ada kontak yang tersedia.</p>
            ) : people.map((person) => (
              <button type="button" className={styles.chatContactRow} key={person.id} onClick={() => setActivePerson(person)}>
                <span className={styles.chatAvatarWrap}>
                  <Avatar name={person.name} src={person.fotoProfil} size={38} />
                  <i aria-hidden="true" />
                </span>
                <span className={styles.chatContactCopy}>
                  <strong>{person.name}</strong>
                  <small>{person.relation === "FRIENDS" ? "Teman" : "Mulai chat baru"}</small>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      <button type="button" className={styles.chatDockButton} onClick={() => { setOpen((value) => !value); closeChat(); }} aria-label="Buka chat pribadi" aria-expanded={open || Boolean(activePerson)}>
        <MessageCircle size={23} fill="currentColor" />
        <span>Chat</span>
      </button>
    </>
  );
}
