"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, MessageCircle, Minus, Send, X } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { useRealtime } from "@/lib/realtime/use-realtime";
import { getDirectThreadAction, sendDirectMessageToUserAction } from "@/modules/chat/actions";
import { formatMessagePreview, parseDirectReply } from "@/modules/chat/rules";
import type { DirectChatMessageItem } from "@/modules/chat/types";
import type { FriendPerson } from "@/modules/friends/types";
import styles from "./mobile-shell.module.css";

type ChatDockProps = {
  people: Pick<FriendPerson, "id" | "name" | "fotoProfil" | "relation">[];
};

export function ChatDock({ people }: ChatDockProps) {
  const [open, setOpen] = useState(false);
  const [activePerson, setActivePerson] = useState<ChatDockProps["people"][number] | null>(null);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [messages, setMessages] = useState<DirectChatMessageItem[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  const loadThread = useCallback(async (partnerId: number) => {
    setLoadingThread(true);
    setError(null);
    try {
      const thread = await getDirectThreadAction(partnerId);
      setConversationId(thread.conversationId);
      setMessages(thread.messages);
    } catch {
      setError("Gagal memuat percakapan.");
    } finally {
      setLoadingThread(false);
    }
  }, []);

  useEffect(() => {
    if (!activePerson) return;
    void loadThread(activePerson.id);
  }, [activePerson, loadThread]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  useRealtime(
    [],
    (event) => {
      if (!activePerson) return;
      if (!event.type.startsWith("dm.") && event.type !== "resync") return;
      if (conversationId && event.data?.conversationId && event.data.conversationId !== conversationId) return;
      void loadThread(activePerson.id);
    },
    { includeUser: true, enabled: Boolean(activePerson) },
  );

  function closeChat() {
    setActivePerson(null);
    setConversationId(null);
    setMessages([]);
    setError(null);
    setDraft("");
  }

  async function handleSend(event: React.FormEvent) {
    event.preventDefault();
    const content = draft.trim();
    if (!activePerson || !content || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await sendDirectMessageToUserAction({ recipientId: activePerson.id, content });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setDraft("");
      setConversationId(res.conversationId);
      await loadThread(activePerson.id);
    } catch {
      setError("Gagal mengirim pesan.");
    } finally {
      setSending(false);
    }
  }

  const fullChatHref = activePerson
    ? conversationId
      ? `/chat/${conversationId}`
      : `/chat/baru?to=${activePerson.id}`
    : "/chat";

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
              <Link
                href={fullChatHref}
                className={styles.chatWindowOpenFull}
                aria-label="Buka layar penuh"
                onClick={closeChat}
              >
                <ArrowUpRight size={16} />
              </Link>
              <button type="button" onClick={closeChat} aria-label="Minimalkan chat"><Minus size={17} /></button>
              <button type="button" onClick={closeChat} aria-label="Tutup chat"><X size={17} /></button>
            </div>
          </header>
          <div className={styles.chatWindowBody}>
            {loadingThread && messages.length === 0 ? (
              <span>Memuat pesan...</span>
            ) : messages.length === 0 ? (
              <>
                <Avatar name={activePerson.name} src={activePerson.fotoProfil} size={48} />
                <strong>{activePerson.name}</strong>
                <span>Mulai percakapan pribadi</span>
              </>
            ) : (
              <div className={styles.chatDockMessages}>
                {messages.map((msg) => {
                  const { body } = parseDirectReply(msg.content);
                  const text = body.trim() || formatMessagePreview(msg.content, msg.imageUrl);
                  return (
                    <div
                      key={msg.id}
                      className={`${styles.chatDockMsg} ${msg.isMine ? styles.chatDockMsgMine : styles.chatDockMsgOther}`}
                    >
                      {text}
                    </div>
                  );
                })}
                <div ref={endRef} />
              </div>
            )}
          </div>
          {error && <p className={styles.chatWindowError} role="alert">{error}</p>}
          <form className={styles.chatWindowComposer} onSubmit={handleSend}>
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Tulis pesan..."
              aria-label="Tulis pesan"
              disabled={sending}
            />
            <button type="submit" disabled={!draft.trim() || sending} aria-label="Kirim pesan"><Send size={17} /></button>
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
