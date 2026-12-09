"use client";

import Image from "next/image";
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import {
  CalendarPlus,
  ChevronLeft,
  ImagePlus,
  ListChecks,
  LoaderCircle,
  MapPin,
  Plus,
  Search,
  Smile,
  Trash2,
  X,
} from "lucide-react";
import type { GiphyGifResult } from "@/app/api/giphy/route";
import { uploadFile } from "@/lib/uploads/client";
import { UPLOAD_RULES } from "@/lib/uploads/config";
import { createPostAction } from "@/modules/forum/actions";
import { LocationPickerModal, type SelectedLocation } from "./location-picker-modal";
import styles from "./composer.module.css";

const MAX_POST_LENGTH = 2000;
const EMOJIS = ["😀", "😂", "😍", "😢", "😡", "👍", "🎉", "❤️"];
const GIF_CATEGORIES = [
  { label: "Trending", query: "" },
  { label: "Haha", query: "haha" },
  { label: "Love", query: "love" },
  { label: "Kaget", query: "shocked" },
  { label: "Sedih", query: "sad" },
  { label: "Setuju", query: "agree" },
  { label: "Mantap", query: "awesome" },
] as const;

type ComposerEvent = { title: string; date: string; time: string; location: string; url?: string };
type MentionCandidate = { id: number; name: string; username: string; photo: string | null };
type ComposerProps = { user: { name: string; fotoProfil?: string | null }; events?: ComposerEvent[] };

export function Composer({ user, events = [] }: ComposerProps) {
  const [showTag, setShowTag] = useState(false);
  const [text, setText] = useState("");
  const [mentionRange, setMentionRange] = useState<{ start: number; end: number; query: string } | null>(null);
  const [image, setImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [video, setVideo] = useState<File | null>(null);
  const [videoPreview, setVideoPreview] = useState<string | null>(null);
  const [mentionQuery, setMentionQuery] = useState("");
  const [mentionIds, setMentionIds] = useState<number[]>([]);
  const [mentionSuggestions, setMentionSuggestions] = useState<MentionCandidate[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<SelectedLocation | null>(null);
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showPoll, setShowPoll] = useState(false);
  const [pollOptions, setPollOptions] = useState(["", ""]);
  const [focusedPollIndex, setFocusedPollIndex] = useState<number | null>(0);
  const [selectedEvent, setSelectedEvent] = useState<ComposerEvent | null>(null);
  const [showEvents, setShowEvents] = useState(false);
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [gifQuery, setGifQuery] = useState("");
  const [gifResults, setGifResults] = useState<GiphyGifResult[]>([]);
  const [gifLoading, setGifLoading] = useState(false);
  const [gifError, setGifError] = useState<string | null>(null);
  const [selectedGif, setSelectedGif] = useState<GiphyGifResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const gifSearchInputRef = useRef<HTMLInputElement>(null);
  const mentionPickerRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
      if (videoPreview) URL.revokeObjectURL(videoPreview);
    };
  }, [imagePreview, videoPreview]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!showTag) {
      setMentionSuggestions([]);
      return;
    }
    const query = mentionQuery.trim();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/users/mentions${query ? `?q=${encodeURIComponent(query)}` : ""}`);
        if (response.ok) setMentionSuggestions((await response.json()).users as MentionCandidate[]);
      } catch {
        setMentionSuggestions([]);
      }
    }, query ? 180 : 0);
    return () => window.clearTimeout(timer);
  }, [mentionQuery, showTag]);

  useEffect(() => {
    if (!showTag && !showEmoji && !showEvents) return;

    function handleOutsidePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (showTag && !mentionPickerRef.current?.contains(target)) {
        setShowTag(false);
        setMentionQuery("");
        setMentionSuggestions([]);
      }
      if ((showEmoji || showEvents) && !toolbarRef.current?.contains(target)) {
        setShowEmoji(false);
        setShowEvents(false);
      }
    }

    document.addEventListener("pointerdown", handleOutsidePointerDown);
    return () => document.removeEventListener("pointerdown", handleOutsidePointerDown);
  }, [showTag, showEmoji, showEvents]);

  useEffect(() => {
    if (!showGifPicker) return;

    const controller = new AbortController();
    window.setTimeout(() => gifSearchInputRef.current?.focus(), 0);
    const query = gifQuery.trim();
    const timer = window.setTimeout(async () => {
      setGifLoading(true);
      setGifError(null);
      try {
        const response = await fetch(
          `/api/giphy${query ? `?q=${encodeURIComponent(query)}` : ""}`,
          { signal: controller.signal },
        );
        const data = (await response.json().catch(() => null)) as { gifs?: GiphyGifResult[]; error?: string } | null;
        if (!response.ok) {
          setGifResults([]);
          setGifError(data?.error ?? "Gagal memuat GIF dari Giphy.");
          return;
        }
        setGifResults(data?.gifs ?? []);
      } catch (fetchError) {
        if ((fetchError as Error).name === "AbortError") return;
        setGifResults([]);
        setGifError(fetchError instanceof Error ? fetchError.message : "Gagal memuat GIF dari Giphy.");
      } finally {
        setGifLoading(false);
      }
    }, query ? 220 : 0);

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setShowGifPicker(false);
    }
    document.addEventListener("keydown", handleEscape);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [gifQuery, showGifPicker]);

  function resizeTextarea() {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.max(52, textarea.scrollHeight)}px`;
  }

  function handleMediaChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    if (!file) return;

    const isVideo = UPLOAD_RULES.video.mimes.includes(file.type) || file.type.startsWith("video/");
    if (isVideo) {
      const rule = UPLOAD_RULES.video;
      if (!rule.mimes.includes(file.type)) {
        setError(`Format video harus ${rule.label}.`);
        event.target.value = "";
        return;
      }
      if (file.size > rule.maxBytes) {
        setError(`Ukuran video maksimal ${rule.maxBytes / 1024 / 1024} MB.`);
        event.target.value = "";
        return;
      }
      setVideo(file);
      setVideoPreview(URL.createObjectURL(file));
      setImage(null);
      setImagePreview(null);
      setSelectedGif(null);
    } else {
      const rule = UPLOAD_RULES.image;
      if (!rule.mimes.includes(file.type)) {
        setError(`Format media harus ${rule.label} atau ${UPLOAD_RULES.video.label}.`);
        event.target.value = "";
        return;
      }
      if (file.size > rule.maxBytes) {
        setError(`Ukuran gambar maksimal ${rule.maxBytes / 1024 / 1024} MB.`);
        event.target.value = "";
        return;
      }
      setImage(file);
      setImagePreview(URL.createObjectURL(file));
      setVideo(null);
      setVideoPreview(null);
      setSelectedGif(null);
    }

    setError(null);
    setNotice(null);
  }

  function removeImage() {
    setImage(null);
    setImagePreview(null);
    if (mediaInputRef.current) mediaInputRef.current.value = "";
  }

  function removeVideo() {
    setVideo(null);
    setVideoPreview(null);
    if (mediaInputRef.current) mediaInputRef.current.value = "";
  }

  function selectGif(gif: GiphyGifResult) {
    setSelectedGif(gif);
    setImage(null);
    setImagePreview(null);
    setVideo(null);
    setVideoPreview(null);
    if (mediaInputRef.current) mediaInputRef.current.value = "";
    setShowGifPicker(false);
    setError(null);
    setNotice(null);
  }

  function removeGif() {
    setSelectedGif(null);
  }

  function handleTextChange(value: string) {
    setText(value);
    setError(null);
    setNotice(null);
    window.requestAnimationFrame(resizeTextarea);

    const match = value.match(/(?:^|\s)@([^\s@]*)$/);
    if (!match) {
      setShowTag(false);
      setMentionQuery("");
      setMentionRange(null);
      return;
    }

    const query = match[1] ?? "";
    const start = value.length - query.length - 1;
    setShowTag(true);
    setMentionQuery(query);
    setMentionRange({ start, end: value.length, query });
  }

  function selectMention(candidate: MentionCandidate) {
    const range = mentionRange;
    const currentText = text;
    // Ganti query parsial (@adr) dengan nama tampilan akun (@Adrian), bukan username/NPM.
    const token = `@${candidate.name}`;
    const nextText = range
      ? `${currentText.slice(0, range.start)}${token} ${currentText.slice(range.end)}`
      : `${currentText}${token} `;

    setText(nextText);
    setMentionIds((current) => current.includes(candidate.id) ? current : [...current, candidate.id]);
    setShowTag(false);
    setMentionQuery("");
    setMentionRange(null);
    setMentionSuggestions([]);
    window.setTimeout(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.focus();
      textarea.setSelectionRange(nextText.length, nextText.length);
      resizeTextarea();
    }, 0);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const trimmedText = text.trim();
    const hasMedia = Boolean(image || video || selectedGif);
    if (!trimmedText && !hasMedia) {
      setError("Tulis sesuatu atau tambahkan media sebelum mengirim postingan.");
      textareaRef.current?.focus();
      return;
    }

    if (trimmedText.length > MAX_POST_LENGTH) {
      setError(`Postingan maksimal ${MAX_POST_LENGTH} karakter.`);
      return;
    }

    setSubmitting(true);
    setError(null);
    setNotice(null);

    try {
      const [uploadedImage, uploadedVideo] = await Promise.all([
        image ? uploadFile(image, "forum") : Promise.resolve(null),
        video ? uploadFile(video, "forum") : Promise.resolve(null),
      ]);

      const result = await createPostAction({
        text: trimmedText,
        mentionUserIds: mentionIds,
        image: uploadedImage,
        video: uploadedVideo,
        gif: selectedGif
          ? {
              provider: "giphy",
              id: selectedGif.id,
              url: selectedGif.url,
              title: selectedGif.title,
              width: selectedGif.width,
              height: selectedGif.height,
            }
          : null,
        location: selectedLocation
          ? {
              label: selectedLocation.label,
              ...(selectedLocation.url ? { url: selectedLocation.url } : {}),
            }
          : null,
        latitude: selectedLocation?.latitude ?? null,
        longitude: selectedLocation?.longitude ?? null,
        event: selectedEvent,
        poll: showPoll ? { question: trimmedText.slice(0, 180), options: pollOptions } : null,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setText("");
      setImage(null);
      setVideo(null);
      setSelectedGif(null);
      setMentionQuery("");
      setMentionIds([]);
      setMentionSuggestions([]);
      setShowTag(false);
      setSelectedLocation(null);
      setSelectedEvent(null);
      setShowPoll(false);
      setPollOptions(["", ""]);
      setImagePreview(null);
      setVideoPreview(null);
      if (mediaInputRef.current) mediaInputRef.current.value = "";
      if (textareaRef.current) textareaRef.current.style.height = "";
      setNotice(
        result.isPrivate
          ? "Postingan disimpan di profil privat Anda (tidak tampil di Beranda publik)."
          : "Postingan berhasil dikirim.",
      );
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Gagal mengirim postingan, coba lagi");
    } finally {
      setSubmitting(false);
    }
  }

  const canPost = (text.trim().length > 0 || Boolean(image || video || selectedGif)) && !submitting;

  return (
    <>
    <form
      className={styles.composerCard}
      onSubmit={handleSubmit}
      aria-label="Buat postingan"
    >
      <div className={styles.composerRow}>
        <div className={styles.avatarCol}>
          {user.fotoProfil ? (
            <Image
              src={user.fotoProfil}
              alt={user.name}
              className={styles.avatar}
              width={40}
              height={40}
            />
          ) : (
            <span className={styles.avatarFallback} aria-hidden="true">
              {user.name.charAt(0).toUpperCase()}
            </span>
          )}
        </div>

        <div className={styles.mainCol}>
          <div className={styles.inputWrap}>
            <textarea
              ref={textareaRef}
              className={styles.textarea}
              value={text}
              rows={2}
              onChange={(event) => handleTextChange(event.target.value)}
              placeholder={showPoll ? "Ask a question" : "Apa yang anda pikirkan ?..."}
              maxLength={MAX_POST_LENGTH}
              aria-label="Isi postingan"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "composer-error" : undefined}
            />

            {showTag && mentionSuggestions.length > 0 && (
              <div ref={mentionPickerRef} className={styles.mentionSuggestions}>
                {mentionSuggestions
                  .filter((candidate) => !mentionIds.includes(candidate.id))
                  .map((candidate) => (
                    <button
                      type="button"
                      key={candidate.id}
                      onMouseDown={(event) => {
                        event.preventDefault();
                        selectMention(candidate);
                      }}
                    >
                      <span>
                        {candidate.name}
                        <small>@{candidate.username}</small>
                      </span>
                    </button>
                  ))}
              </div>
            )}
          </div>

          {imagePreview && (
            <div className={styles.mediaPreview}>
              <Image
                src={imagePreview}
                alt="Pratinjau gambar postingan"
                width={600}
                height={400}
                className={styles.mediaImage}
              />
              <button
                type="button"
                className={styles.removeMedia}
                onClick={removeImage}
                aria-label="Hapus gambar"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          )}

          {videoPreview && (
            <div className={styles.mediaPreview}>
              <video
                src={videoPreview}
                controls
                muted
                preload="metadata"
                aria-label="Pratinjau video postingan"
                className={styles.mediaVideo}
              />
              <button
                type="button"
                className={styles.removeMedia}
                onClick={removeVideo}
                aria-label="Hapus video"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          )}

          {selectedGif && (
            <div className={styles.mediaPreview}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={selectedGif.url}
                alt={selectedGif.title || "Pratinjau GIF postingan"}
                className={styles.mediaImage}
              />
              <span className={styles.gifPreviewTag}>GIF</span>
              <button
                type="button"
                className={styles.removeMedia}
                onClick={removeGif}
                aria-label="Hapus GIF"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          )}

          {(selectedLocation || selectedEvent) && (
            <div className={styles.metaChips}>
              {selectedLocation && (
                <span className={styles.metaChip}>
                  <MapPin size={14} aria-hidden="true" />
                  <span>{selectedLocation.label}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedLocation(null)}
                    aria-label="Hapus lokasi"
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                </span>
              )}
              {selectedEvent && (
                <span className={styles.metaChip}>
                  <CalendarPlus size={14} aria-hidden="true" />
                  <span>{selectedEvent.title}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedEvent(null)}
                    aria-label="Hapus event"
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                </span>
              )}
            </div>
          )}

          {showPoll && (
            <div className={styles.pollBox}>
              {pollOptions.map((option, index) => (
                <div
                  key={index}
                  className={`${styles.pollChoiceRow} ${focusedPollIndex === index ? styles.pollChoiceRowFocused : ""}`}
                >
                  <input
                    className={styles.pollChoiceInput}
                    value={option}
                    onFocus={() => setFocusedPollIndex(index)}
                    onBlur={() => setFocusedPollIndex((current) => (current === index ? null : current))}
                    onChange={(event) =>
                      setPollOptions((current) =>
                        current.map((item, itemIndex) => (itemIndex === index ? event.target.value : item)),
                      )
                    }
                    placeholder={`Choice ${index + 1}`}
                    maxLength={80}
                    aria-label={`Choice ${index + 1}`}
                  />
                  {focusedPollIndex === index && (
                    <span className={styles.pollChoiceCount}>{option.length} / 80</span>
                  )}
                </div>
              ))}
              {pollOptions.length < 4 && (
                <button
                  type="button"
                  className={styles.addPollOption}
                  onClick={() => {
                    const nextIndex = pollOptions.length;
                    setPollOptions((current) => [...current, ""]);
                    setFocusedPollIndex(nextIndex);
                  }}
                >
                  <span>Add choice</span>
                  <Plus size={18} aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          {showPoll ? (
            <div className={styles.pollFooterBar}>
              <div className={styles.pollFooterActions}>
                <button
                  type="button"
                  className={styles.pollBackButton}
                  onClick={() => setShowPoll(false)}
                  disabled={submitting}
                >
                  <ChevronLeft size={16} aria-hidden="true" />
                  <span>Back</span>
                </button>
                <span className={styles.pollDivider} aria-hidden="true" />
                <button
                  type="button"
                  className={styles.pollRemoveButton}
                  onClick={() => {
                    setShowPoll(false);
                    setPollOptions(["", ""]);
                    setFocusedPollIndex(0);
                  }}
                  disabled={submitting}
                >
                  <Trash2 size={15} aria-hidden="true" />
                  <span>Remove poll</span>
                </button>
              </div>

              <button
                type="submit"
                className={styles.postButton}
                aria-label="Kirim postingan"
                disabled={!canPost}
              >
                {submitting ? <LoaderCircle className={styles.spinner} size={18} aria-hidden="true" /> : "Post"}
              </button>
            </div>
          ) : (
            <div className={styles.footerBar}>
            <div ref={toolbarRef} className={styles.toolbar}>
              {showEmoji && (
                <div className={styles.emojiPicker}>
                  {EMOJIS.map((emoji) => (
                    <button
                      type="button"
                      key={emoji}
                      onClick={() => {
                        setText((value) => `${value}${emoji}`);
                        setShowEmoji(false);
                        textareaRef.current?.focus();
                      }}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}

              {showEvents && events.length > 0 && (
                <div className={styles.attachmentPanel}>
                  {events.map((eventItem) => (
                    <button
                      type="button"
                      key={`${eventItem.title}-${eventItem.date}`}
                      onClick={() => {
                        setSelectedEvent(eventItem);
                        setShowEvents(false);
                      }}
                    >
                      {eventItem.title}
                    </button>
                  ))}
                </div>
              )}

              <input
                ref={mediaInputRef}
                className={styles.hiddenInput}
                type="file"
                accept={[...UPLOAD_RULES.image.mimes, ...UPLOAD_RULES.video.mimes].join(",")}
                onChange={handleMediaChange}
              />

              <button
                type="button"
                className={styles.iconButton}
                onClick={() => mediaInputRef.current?.click()}
                aria-label="Tambahkan foto atau video"
                disabled={submitting}
              >
                <ImagePlus size={20} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={`${styles.iconButton} ${showGifPicker || selectedGif ? styles.iconButtonActive : ""}`}
                onClick={() => {
                  setShowEmoji(false);
                  setShowEvents(false);
                  setShowGifPicker(true);
                }}
                aria-label="Pilih GIF dari Giphy"
                disabled={submitting}
              >
                <span className={styles.gifIconBadge} aria-hidden="true">GIF</span>
              </button>
              <button
                type="button"
                className={`${styles.iconButton} ${showPoll ? styles.iconButtonActive : ""}`}
                onClick={() => setShowPoll((value) => !value)}
                aria-label="Tambahkan polling"
                disabled={submitting}
              >
                <ListChecks size={20} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={`${styles.iconButton} ${showEmoji ? styles.iconButtonActive : ""}`}
                onClick={() => {
                  setShowEvents(false);
                  setShowEmoji((value) => !value);
                }}
                aria-label="Tambahkan emotikon"
                disabled={submitting}
              >
                <Smile size={20} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={`${styles.iconButton} ${selectedLocation ? styles.iconButtonActive : ""}`}
                onClick={() => {
                  setShowEmoji(false);
                  setShowEvents(false);
                  setShowLocationPicker(true);
                }}
                aria-label="Tambahkan lokasi"
                disabled={submitting}
              >
                <MapPin size={20} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={`${styles.iconButton} ${selectedEvent || showEvents ? styles.iconButtonActive : ""}`}
                onClick={() => {
                  setShowEmoji(false);
                  setShowEvents((value) => !value);
                }}
                aria-label="Tambahkan event"
                disabled={submitting}
              >
                <CalendarPlus size={20} aria-hidden="true" />
              </button>
            </div>

            <div className={styles.submitGroup}>
              {text.length > 0 && (
                <span className={styles.charCount} aria-live="polite">
                  {text.length}/{MAX_POST_LENGTH}
                </span>
              )}
              <button
                type="submit"
                className={styles.postButton}
                aria-label="Kirim postingan"
                disabled={!canPost}
              >
                {submitting ? <LoaderCircle className={styles.spinner} size={18} aria-hidden="true" /> : "Post"}
              </button>
            </div>
          </div>
          )}

          {error && (
            <p id="composer-error" className={styles.error} role="alert">
              {error}
            </p>
          )}
          {notice && (
            <p className={styles.notice} role="status">
              {notice}
            </p>
          )}
        </div>
      </div>
    </form>

    {showGifPicker && (
      <div
        className={styles.gifOverlay}
        role="presentation"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShowGifPicker(false);
        }}
      >
        <div
          className={styles.gifModal}
          role="dialog"
          aria-modal="true"
          aria-label="Search GIFs"
          onMouseDown={(event) => event.stopPropagation()}
        >
          <div className={styles.gifModalHeader}>
            <h2>Search GIFs</h2>
            <button
              type="button"
              className={styles.gifModalClose}
              onClick={() => setShowGifPicker(false)}
              aria-label="Tutup pemilih GIF"
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>

          <div className={styles.gifSearchWrap}>
            <Search size={17} className={styles.gifSearchIcon} aria-hidden="true" />
            <input
              ref={gifSearchInputRef}
              type="search"
              className={styles.gifSearchInput}
              value={gifQuery}
              onChange={(event) => setGifQuery(event.target.value)}
              placeholder="Search for GIFs..."
              aria-label="Search for GIFs"
            />
          </div>

          <div className={styles.gifCategories} role="tablist" aria-label="Kategori GIF">
            {GIF_CATEGORIES.map((category) => {
              const isActive = gifQuery.trim().toLowerCase() === category.query;
              return (
                <button
                  type="button"
                  key={category.label}
                  role="tab"
                  aria-selected={isActive}
                  className={`${styles.gifCategoryChip} ${isActive ? styles.gifCategoryChipActive : ""}`}
                  onClick={() => setGifQuery(category.query)}
                >
                  {category.label}
                </button>
              );
            })}
          </div>

          <div className={styles.gifGridBody}>
            {gifLoading ? (
              <div className={styles.gifState}>
                <LoaderCircle className={styles.spinner} size={22} aria-hidden="true" />
                <span>Memuat GIF...</span>
              </div>
            ) : gifError ? (
              <p className={styles.gifError}>{gifError}</p>
            ) : gifResults.length === 0 ? (
              <p className={styles.gifEmpty}>GIF tidak ditemukan.</p>
            ) : (
              <div className={styles.gifGrid}>
                {gifResults.map((gif) => (
                  <button
                    type="button"
                    key={gif.id}
                    className={styles.gifGridItem}
                    onClick={() => selectGif(gif)}
                    aria-label={`Pilih GIF ${gif.title}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={gif.previewUrl} alt={gif.title} loading="lazy" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    )}
    {showLocationPicker && (
      <LocationPickerModal
        initialLocation={selectedLocation}
        onSelect={(loc) => {
          setSelectedLocation(loc);
          setShowLocationPicker(false);
        }}
        onClose={() => setShowLocationPicker(false)}
      />
    )}
    </>
  );
}
