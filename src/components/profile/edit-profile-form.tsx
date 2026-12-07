"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type ChangeEvent, type FormEvent } from "react";
import { ArrowLeft, CalendarDays, Eye, EyeOff, ImagePlus, UserRound, X } from "lucide-react";
import { uploadFile, type UploadResult } from "@/lib/uploads/client";
import { UPLOAD_RULES } from "@/lib/uploads/config";
import { updateProfileAction } from "@/app/(user)/profil/ubah/actions";
import styles from "./edit-profile.module.css";

export type EditProfileUser = {
  name: string;
  nickname: string | null;
  username: string;
  email: string | null;
  jurusan: string | null;
  bio: string | null;
  fotoProfil: string | null;
  fotoSampul: string | null;
  userType: "MAHASISWA" | "DOSEN" | null;
  createdAt: Date;
};

type EditProfileFormProps = {
  user: EditProfileUser;
  mode?: "page" | "modal";
  onClose?: () => void;
};

export function EditProfileForm({ user, mode = "page", onClose }: EditProfileFormProps) {
  const router = useRouter();
  const [nickname, setNickname] = useState(user.nickname ?? "");
  const [email, setEmail] = useState(user.email ?? "");
  const [bio, setBio] = useState(user.bio ?? "");
  const [photo, setPhoto] = useState<UploadResult | null>(null);
  const [committedName, setCommittedName] = useState(user.nickname?.trim() || user.name);
  const [preview, setPreview] = useState(user.fotoProfil);
  const [coverPreview, setCoverPreview] = useState(user.fotoSampul);
  const [coverUpdate, setCoverUpdate] = useState<string | null | undefined>(undefined);
  const [isPreview, setIsPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const roleLabel = user.userType === "DOSEN" ? "Dosen" : "Mahasiswa";
  const profileLine = user.jurusan ? `${roleLabel} - ${user.jurusan}` : roleLabel;
  const trimmedNickname = nickname.trim();
  const displayName = trimmedNickname || user.name;
  const showPreviewFullName = Boolean(trimmedNickname && trimmedNickname !== user.name.trim());
  const showCommittedFullName = Boolean(user.nickname?.trim() && user.nickname.trim() !== user.name.trim());
  const joinedText = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(user.createdAt));

  function handleDismiss() {
    if (pending) return;
    if (mode === "modal") onClose?.();
    else router.push("/profil");
  }

  useEffect(() => {
    if (mode === "modal") {
      const previousOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = previousOverflow;
      };
    }
  }, [mode]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || pending) return;
      if (mode === "modal") onClose?.();
      else if (window.matchMedia("(min-width: 768px)").matches) router.push("/profil");
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mode, onClose, pending, router]);

  function handlePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const rule = UPLOAD_RULES.image;
    if (!rule.mimes.includes(file.type)) {
      setError(`Format foto harus ${rule.label}.`);
      event.target.value = "";
      return;
    }
    if (file.size > rule.maxBytes) {
      setError(`Ukuran foto maksimal ${rule.maxBytes / 1024 / 1024} MB.`);
      event.target.value = "";
      return;
    }
    setError(null);
    setPreview(URL.createObjectURL(file));
    event.target.value = "";
    startTransition(async () => {
      try {
        const result = await uploadFile(file, "avatars");
        setPhoto(result);
        setPreview(result.url);
      } catch (uploadError) {
        setPreview(user.fotoProfil);
        setError(uploadError instanceof Error ? uploadError.message : "Gagal mengunggah foto");
      }
    });
  }

  function handleCover(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const rule = UPLOAD_RULES.image;
    if (!rule.mimes.includes(file.type)) {
      setError(`Format sampul harus ${rule.label}.`);
      event.target.value = "";
      return;
    }
    if (file.size > rule.maxBytes) {
      setError(`Ukuran sampul maksimal ${rule.maxBytes / 1024 / 1024} MB.`);
      event.target.value = "";
      return;
    }
    setError(null);
    const previousCover = coverPreview;
    setCoverPreview(URL.createObjectURL(file));
    event.target.value = "";
    startTransition(async () => {
      try {
        const result = await uploadFile(file, "covers");
        setCoverUpdate(result.url);
        setCoverPreview(result.url);
      } catch (uploadError) {
        setCoverPreview(previousCover);
        setError(uploadError instanceof Error ? uploadError.message : "Gagal mengunggah sampul");
      }
    });
  }

  function handleRemoveCover() {
    if (pending) return;
    setError(null);
    setCoverPreview(null);
    setCoverUpdate(null);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await updateProfileAction({
        nickname,
        email,
        bio,
        fotoProfil: photo?.url,
        fotoSampul: coverUpdate,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setCommittedName(nickname.trim() || user.name);
      if (mode === "modal") {
        router.refresh();
        onClose?.();
        return;
      }
      setNotice("Profil berhasil disimpan.");
      window.setTimeout(() => {
        window.location.href = "/profil";
      }, 400);
    });
  }

  return (
    <div
      className={`${styles.backdrop} ${mode === "modal" ? styles.modalBackdrop : ""}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) handleDismiss();
      }}
    >
      <form
        className={`${styles.page} ${mode === "modal" ? styles.modalPage : ""}`}
        role={mode === "modal" ? "dialog" : undefined}
        aria-modal={mode === "modal" ? "true" : undefined}
        aria-labelledby="edit-profile-title"
        onSubmit={submit}
      >
        <header className={styles.header}>
          <div className={styles.headerLeft}>
            {mode === "modal" ? (
              <button
                type="button"
                className={styles.backButton}
                aria-label="Tutup edit profil"
                onClick={handleDismiss}
              >
                <X size={22} aria-hidden="true" />
              </button>
            ) : (
              <Link href="/profil" className={styles.backButton} aria-label="Kembali ke profil">
                <ArrowLeft size={28} className={styles.mobileIcon} aria-hidden="true" />
                <X size={22} className={styles.desktopIcon} aria-hidden="true" />
              </Link>
            )}
            <h1 id="edit-profile-title">Edit Profil</h1>
          </div>

          <div className={styles.headerActions}>
            <button
              type="button"
              className={`${styles.previewButton} ${isPreview ? styles.previewButtonActive : ""}`}
              aria-pressed={isPreview}
              onClick={() => setIsPreview((value) => !value)}
              disabled={pending}
            >
              {isPreview ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
              <span>Preview</span>
            </button>
            <button type="submit" className={styles.saveButton} disabled={pending}>
              {pending ? "Menyimpan..." : "Simpan"}
            </button>
          </div>
        </header>

        <main className={styles.card}>
          {isPreview ? (
            <div className={styles.previewPane}>
              <p className={styles.previewBanner}>Pratinjau tampilan profil</p>
              <div className={styles.cover} aria-hidden={!coverPreview}>
                {coverPreview && (
                  // URL is returned by the validated upload endpoint or existing profile data.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className={styles.coverImage} src={coverPreview} alt={`Pratinjau sampul ${displayName}`} />
                )}
              </div>
              <div className={styles.body}>
                <div className={styles.avatar}>
                  {preview ? (
                    // URL is returned by the validated upload endpoint or existing profile data.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={preview} alt={`Foto profil ${displayName}`} />
                  ) : (
                    <UserRound size={58} aria-hidden="true" />
                  )}
                </div>

                <section className={styles.previewIdentity} aria-label="Pratinjau identitas profil">
                  <h2>{displayName || "Nama pengguna"}</h2>
                  {showPreviewFullName && <p className={styles.fullNameHandle}>{user.name}</p>}
                  <p className={styles.previewRole}>{profileLine}</p>
                  {bio.trim() ? (
                    <p className={styles.previewBio}>{bio.trim()}</p>
                  ) : (
                    <p className={styles.previewBioEmpty}>Belum ada bio.</p>
                  )}
                  <p className={styles.joined}>
                    <CalendarDays size={16} aria-hidden="true" /> Joined {joinedText}
                  </p>
                </section>

                {error && <p className={styles.error} role="alert">{error}</p>}
                {notice && <p className={styles.notice} role="status">{notice}</p>}
              </div>
            </div>
          ) : (
            <>
              <div className={styles.cover}>
                {coverPreview && (
                  // URL is returned by the validated upload endpoint or existing profile data.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className={styles.coverImage} src={coverPreview} alt={`Sampul profil ${committedName}`} />
                )}
                <div className={styles.coverActions}>
                  <label className={styles.coverActionButton} title="Ganti foto sampul">
                    <ImagePlus size={20} strokeWidth={1.8} aria-hidden="true" />
                    <span className={styles.visuallyHidden}>Ganti foto sampul</span>
                    <input
                      type="file"
                      accept={UPLOAD_RULES.image.mimes.join(",")}
                      onChange={handleCover}
                      disabled={pending}
                    />
                  </label>
                  {coverPreview && (
                    <button
                      type="button"
                      className={styles.coverActionButton}
                      aria-label="Hapus foto sampul"
                      title="Hapus foto sampul"
                      onClick={handleRemoveCover}
                      disabled={pending}
                    >
                      <X size={20} strokeWidth={2} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
              <div className={styles.body}>
                <div className={styles.avatar}>
                  {preview ? (
                    // URL is returned by the validated upload endpoint or existing profile data.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={preview} alt={`Foto profil ${committedName}`} />
                  ) : (
                    <UserRound size={58} aria-hidden="true" />
                  )}
                  <label className={styles.avatarUpload}>
                    <ImagePlus size={22} strokeWidth={1.8} aria-hidden="true" />
                    <span className={styles.visuallyHidden}>Ganti foto profil</span>
                    <input
                      type="file"
                      accept={UPLOAD_RULES.image.mimes.join(",")}
                      onChange={handlePhoto}
                      disabled={pending}
                    />
                  </label>
                </div>

                <section className={`${styles.identity} ${styles.mobileIdentity}`} aria-labelledby="edit-profile-name">
                  <h2 id="edit-profile-name">{committedName || "Nama pengguna"}</h2>
                  {showCommittedFullName && <p className={styles.fullNameHandle}>{user.name}</p>}
                  <p>{profileLine}</p>
                  <p className={styles.joined}>
                    <CalendarDays size={18} aria-hidden="true" /> Joined {joinedText}
                  </p>
                </section>

                <section className={styles.formSection} aria-labelledby="intro-title">
                  <h2 id="intro-title">Intro</h2>
                  <div className={styles.fieldLabelRow}>
                    <label htmlFor="bio">Bio</label>
                    <span className={styles.charCount}>{bio.length}/300</span>
                  </div>
                  <textarea
                    id="bio"
                    value={bio}
                    onChange={(event) => setBio(event.target.value)}
                    placeholder="Beri deskripsi tentang anda...."
                    maxLength={300}
                    disabled={pending}
                  />
                </section>

                <section className={styles.formSection} aria-labelledby="detail-title">
                  <h2 id="detail-title">Detail Pribadi</h2>
                  <label htmlFor="nickname">Nickname</label>
                  <input
                    id="nickname"
                    value={nickname}
                    onChange={(event) => setNickname(event.target.value)}
                    disabled={pending}
                    maxLength={50}
                    placeholder="Nama yang ingin ditampilkan"
                  />
                  <label htmlFor="name">Nama Lengkap</label>
                  <input id="name" className={styles.lockedInput} value={user.name} disabled readOnly aria-readonly="true" />
                  <label htmlFor="nim">NPM / NIM</label>
                  <input id="nim" className={styles.lockedInput} value={user.username} disabled readOnly aria-readonly="true" />
                  <label htmlFor="status">Status</label>
                  <input id="status" className={styles.lockedInput} value={roleLabel} disabled readOnly aria-readonly="true" />
                  <label htmlFor="jurusan">Jurusan</label>
                  <input id="jurusan" className={styles.lockedInput} value={user.jurusan ?? "-"} disabled readOnly aria-readonly="true" />
                  <label htmlFor="email">
                    Email <span className={styles.optionalTag}>(Opsional)</span>
                  </label>
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    disabled={pending}
                    maxLength={254}
                    placeholder="nama@email.com"
                  />
                </section>

                {error && <p className={styles.error} role="alert">{error}</p>}
                {notice && <p className={styles.notice} role="status">{notice}</p>}
              </div>
            </>
          )}
        </main>
      </form>
    </div>
  );
}
