"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight, ImagePlus, X } from "lucide-react";
import { uploadFile, type UploadResult } from "@/lib/uploads/client";
import { createListingAction, updateListingAction } from "@/modules/marketplace/actions";
import {
  ALLOWED_PHOTO_TYPES,
  AVAILABILITY_OPTIONS,
  CATEGORY_OPTIONS,
  CONDITION_OPTIONS,
  MAX_CATEGORY_OTHER_LENGTH,
  MAX_LISTING_PHOTOS,
} from "@/modules/marketplace/constants";
import { validateListingForm, type ListingFormErrors, type ListingFormValues } from "@/modules/marketplace/form-validation";
import { parseDigits } from "@/modules/marketplace/format";
import type { EditablePhoto } from "@/modules/marketplace/queries";
import styles from "./marketplace.module.css";

const EMPTY_VALUES: ListingFormValues = {
  title: "",
  price: "",
  category: "",
  categoryOther: "",
  condition: "",
  availability: "",
  description: "",
  location: "",
  allowCod: false,
  allowShipping: false,
};

type Props = {
  mode: "create" | "edit";
  /** Wajib pada mode edit. */
  listingId?: number;
  /** Alamat tujuan setelah mode edit berhasil disimpan. */
  cancelHref?: string;
  initialValues?: ListingFormValues;
  /** Foto yang sudah tersimpan, berurutan (mode edit). */
  initialPhotos?: EditablePhoto[];
};

// Satu foto di pengelola foto: yang sudah tersimpan, atau berkas baru (pratinjau lokal, diunggah saat disimpan).
type PhotoItem =
  | { key: string; kind: "existing"; photo: EditablePhoto }
  | { key: string; kind: "new"; file: File; preview: string; uploaded?: UploadResult };

let photoKey = 0;
const nextKey = () => `p${++photoKey}`;

export function ListingForm({ mode, listingId, cancelHref = "/marketplace/jual", initialValues, initialPhotos = [] }: Props) {
  const [values, setValues] = useState<ListingFormValues>(initialValues ?? EMPTY_VALUES);
  const [items, setItems] = useState<PhotoItem[]>(() =>
    initialPhotos.map((photo) => ({ key: nextKey(), kind: "existing" as const, photo })),
  );
  const [errors, setErrors] = useState<ListingFormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const router = useRouter();

  const isEdit = mode === "edit";

  // Pratinjau lokal dilepas saat foto dibuang dan saat form ditutup.
  const previews = useRef<string[]>([]);
  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function addFiles(list: ArrayLike<File> | null) {
    if (!list || list.length === 0) return;
    const room = MAX_LISTING_PHOTOS - items.length;
    const chosen = Array.from(list);
    const accepted = chosen.slice(0, Math.max(room, 0));
    if (accepted.length < chosen.length) setErrors((prev) => ({ ...prev, photo: `Foto maksimal ${MAX_LISTING_PHOTOS}.` }));
    else setErrors((prev) => ({ ...prev, photo: undefined }));
    setItems((prev) => [
      ...prev,
      ...accepted.map((file) => {
        const preview = URL.createObjectURL(file);
        previews.current.push(preview);
        return { key: nextKey(), kind: "new" as const, file, preview };
      }),
    ]);
    setSubmitError(null);
  }

  // Seret-dan-lepas ke area unggah: hanya gambar yang diterima; berkas lain ditolak dengan pesan galat foto.
  function handleDrop(event: React.DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    const dropped = Array.from(event.dataTransfer.files);
    const images = dropped.filter((file) => ALLOWED_PHOTO_TYPES.includes(file.type));
    addFiles(images);
    if (images.length < dropped.length) setErrors((prev) => ({ ...prev, photo: "Format gambar harus JPG, PNG, atau WebP." }));
  }

  function removeItem(key: string) {
    setItems((prev) => prev.filter((item) => item.key !== key));
    setErrors((prev) => ({ ...prev, photo: undefined }));
  }

  function moveItem(key: string, to: number) {
    setItems((prev) => {
      const from = prev.findIndex((item) => item.key === key);
      if (from < 0 || to < 0 || to >= prev.length) return prev;
      const next = [...prev];
      next.splice(to, 0, next.splice(from, 1)[0]);
      return next;
    });
  }

  function setField<K extends keyof ListingFormValues>(key: K, value: ListingFormValues[K]) {
    setValues((prev) => ({ ...prev, [key]: value }));
    setSubmitError(null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitError(null);

    const newFiles = items.flatMap((item) => (item.kind === "new" ? [item.file] : []));
    const found = validateListingForm(
      values,
      newFiles.map((file) => ({ type: file.type, size: file.size })),
      { existingCount: items.length - newFiles.length },
    );
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      // 1) Unggah foto baru ke Cloudinary lewat /api/upload, satu per satu. Hasil tiap unggahan langsung
      // disimpan di state agar percobaan ulang (setelah gagal menyimpan) tidak mengunggah foto yang sama dua kali.
      const resolved: EditablePhoto[] = [];
      const pendingCount = items.filter((it) => it.kind === "new" && !it.uploaded).length;
      let done = 0;
      for (const item of items) {
        if (item.kind === "existing") {
          const { url, publicId, format, bytes, width, height } = item.photo;
          resolved.push({ url, publicId, format, bytes, width, height });
          continue;
        }
        let result = item.uploaded ?? null;
        if (!result) {
          setProgress(`Mengunggah foto ${++done} dari ${pendingCount}…`);
          try {
            result = await uploadFile(item.file, "marketplace");
          } catch (error) {
            setErrors({ photo: `${item.file.name}: ${(error as Error).message}` });
            return;
          }
          const uploadedResult = result;
          setItems((prev) => prev.map((it) => (it.key === item.key && it.kind === "new" ? { ...it, uploaded: uploadedResult } : it)));
        }
        const { url, publicId, format, bytes, width, height } = result;
        resolved.push({ url, publicId, format: format as EditablePhoto["format"], bytes, width, height });
      }
      setProgress(null);

      // 2) Simpan tawaran lewat server action; validasi server tetap berlaku.
      const base = {
        title: values.title,
        price: parseDigits(values.price) ?? 0,
        category: values.category,
        categoryOther: values.category === "OTHER" ? (values.categoryOther ?? "").trim() : null,
        condition: values.condition,
        availability: values.availability,
        description: values.description,
        location: values.location,
        allowCod: values.allowCod,
        allowShipping: values.allowShipping,
        photos: resolved,
      };
      const result = isEdit ? await updateListingAction({ ...base, listingId }) : await createListingAction(base);

      if (!result.ok) {
        // Server menamai galat foto "photos" (daftar); form menyebutnya "photo".
        const { photos: photosError, ...fieldErrors } = (result.fieldErrors ?? {}) as ListingFormErrors & { photos?: string };
        setErrors({ ...fieldErrors, ...(photosError && { photo: photosError }) });
        setSubmitError(result.error);
        return;
      }
      router.push(isEdit ? cancelHref : `/marketplace/${result.slug}`);
      router.refresh();
    } catch {
      setSubmitError("Terjadi kesalahan jaringan, coba lagi.");
    } finally {
      setSubmitting(false);
      setProgress(null);
    }
  }

  const priceDisplay = values.price ? Number(values.price).toLocaleString("id-ID") : "";

  return (
    <div className={styles.page}>
      <form className={styles.formCard} onSubmit={handleSubmit} noValidate>
        <div className={styles.formHead}>
          <Link href={isEdit ? cancelHref : "/marketplace"} className={styles.backBtn} aria-label="Kembali">
            <ArrowLeft size={22} aria-hidden="true" />
          </Link>
          <h1>{isEdit ? "Edit Tawaran" : "Tawaran Baru"}</h1>
        </div>
        <p className={styles.formLead}>Tawaran ke MarketPlace</p>

        <div className={styles.formCols}>
          <fieldset className={styles.fieldset}>
            <legend>Umum</legend>
            <p className={styles.hint}>Beri penjelasan selengkap mungkin</p>

            <label className={styles.field}>
              <span className={styles.label}>Judul <span className={styles.required} aria-hidden="true">*</span></span>
              <input className={styles.input} required value={values.title} onChange={(event) => setField("title", event.target.value)} placeholder="Apa nama barang?" aria-invalid={!!errors.title} maxLength={100} />
              {errors.title && <span className={styles.error} role="alert">{errors.title}</span>}
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Harga <span className={styles.required} aria-hidden="true">*</span></span>
              <input className={styles.input} required inputMode="numeric" value={priceDisplay} onChange={(event) => setField("price", event.target.value.replace(/\D/g, ""))} placeholder="Berapa harga?" aria-invalid={!!errors.price} />
              {errors.price && <span className={styles.error} role="alert">{errors.price}</span>}
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Kategori <span className={styles.required} aria-hidden="true">*</span></span>
              <select className={styles.select} required value={values.category} onChange={(event) => {
                const next = event.target.value as ListingFormValues["category"];
                setValues((prev) => ({ ...prev, category: next, ...(next !== "OTHER" && { categoryOther: "" }) }));
                setErrors((prev) => ({ ...prev, categoryOther: undefined }));
                setSubmitError(null);
              }} aria-invalid={!!errors.category}>
                <option value="">Termasuk kategori apa?</option>
                {CATEGORY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
              {errors.category && <span className={styles.error} role="alert">{errors.category}</span>}
            </label>

            {values.category === "OTHER" && (
              <label className={styles.field}>
                <span className={styles.label}>Sebutkan kategori <span className={styles.required} aria-hidden="true">*</span></span>
                <input
                  className={styles.input}
                  required
                  value={values.categoryOther ?? ""}
                  onChange={(event) => setField("categoryOther", event.target.value)}
                  placeholder="Contoh: Alat musik, Jasa fotokopi"
                  aria-invalid={!!errors.categoryOther}
                  maxLength={MAX_CATEGORY_OTHER_LENGTH}
                />
                {errors.categoryOther && <span className={styles.error} role="alert">{errors.categoryOther}</span>}
              </label>
            )}

            <label className={styles.field}>
              <span className={styles.label}>Kondisi <span className={styles.required} aria-hidden="true">*</span></span>
              <select className={styles.select} required value={values.condition} onChange={(event) => setField("condition", event.target.value as ListingFormValues["condition"])} aria-invalid={!!errors.condition}>
                <option value="">Bagaimana kondisinya?</option>
                {CONDITION_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
              {errors.condition && <span className={styles.error} role="alert">{errors.condition}</span>}
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Ketersediaan <span className={styles.required} aria-hidden="true">*</span></span>
              <select className={styles.select} required value={values.availability} onChange={(event) => setField("availability", event.target.value as ListingFormValues["availability"])} aria-invalid={!!errors.availability}>
                <option value="">Bagaimana ketersediaan barang?</option>
                {AVAILABILITY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
              {errors.availability && <span className={styles.error} role="alert">{errors.availability}</span>}
            </label>

            <div className={styles.field}>
              <span className={styles.label}>Foto Produk <span className={styles.required} aria-hidden="true">*</span></span>
              <p className={styles.hint}>Foto pertama menjadi sampul. Pilih beberapa foto sekaligus atau seret ke area unggah. Maksimal {MAX_LISTING_PHOTOS} foto (JPG, PNG, WebP, 4 MB per foto).</p>
              <ul className={styles.photoGrid}>
                {items.map((item, index) => (
                  <li key={item.key} className={styles.photoTile}>
                    <Image
                      src={item.kind === "existing" ? item.photo.url : item.preview}
                      alt={`Foto ${index + 1}${index === 0 ? " (sampul)" : ""}`}
                      fill
                      unoptimized
                      className={styles.photoImg}
                    />
                    {index === 0 && <span className={styles.coverTag}>Sampul</span>}
                    <div className={styles.tileBar}>
                      {items.length > 1 ? (
                        <span style={{ display: "flex", gap: 4 }}>
                          <button type="button" className={styles.tileBtn} onClick={() => moveItem(item.key, index - 1)} disabled={index === 0 || submitting} aria-label={`Geser foto ${index + 1} ke kiri`}>
                            <ChevronLeft size={14} aria-hidden="true" />
                          </button>
                          <button type="button" className={styles.tileBtn} onClick={() => moveItem(item.key, index + 1)} disabled={index === items.length - 1 || submitting} aria-label={`Geser foto ${index + 1} ke kanan`}>
                            <ChevronRight size={14} aria-hidden="true" />
                          </button>
                        </span>
                      ) : (
                        <span />
                      )}
                      <button type="button" className={`${styles.tileBtn} ${styles.tileBtnDanger}`} onClick={() => removeItem(item.key)} disabled={submitting} aria-label={`Hapus foto ${index + 1}`}>
                        <X size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
                {items.length < MAX_LISTING_PHOTOS && (
                  <li className={items.length === 0 ? styles.dropCell : undefined}>
                    <label
                      className={`${styles.dropAdd} ${items.length === 0 ? styles.dropAddEmpty : ""} ${dragging ? styles.dropAddActive : ""}`}
                      onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
                      onDragLeave={() => setDragging(false)}
                      onDrop={handleDrop}
                    >
                      <ImagePlus size={22} aria-hidden="true" />
                      <span>{items.length === 0 ? "Pilih foto (boleh lebih dari satu)" : "Tambah lagi"}</span>
                      <input
                        className={styles.visuallyHidden}
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(event) => { addFiles(event.target.files); event.target.value = ""; }}
                      />
                    </label>
                  </li>
                )}
              </ul>
              <span className={styles.note}>{items.length} / {MAX_LISTING_PHOTOS} foto</span>
              {errors.photo && <span className={styles.error} role="alert">{errors.photo}</span>}
            </div>
          </fieldset>

          <fieldset className={styles.fieldset}>
            <legend>Detail Selengkapnya</legend>
            <p className={styles.hint}>Beri penjelasan tambahan terkait produk</p>

            <label className={styles.field}>
              <span className={styles.label}>Keterangan <span className={styles.required} aria-hidden="true">*</span></span>
              <textarea className={styles.textarea} required rows={5} value={values.description} onChange={(event) => setField("description", event.target.value)} placeholder="Beri rincian produk?" aria-invalid={!!errors.description} maxLength={2000} />
              {errors.description && <span className={styles.error} role="alert">{errors.description}</span>}
            </label>

            <label className={styles.field}>
              <span className={styles.label}>Lokasi <span className={styles.required} aria-hidden="true">*</span></span>
              <input className={styles.input} required value={values.location} onChange={(event) => setField("location", event.target.value)} placeholder="Lokasi penjualan?" aria-invalid={!!errors.location} />
              {errors.location && <span className={styles.error} role="alert">{errors.location}</span>}
            </label>

            <div className={styles.field}>
              <span id="preference-label" className={styles.label}>Preferensi Penjualan <span className={styles.required} aria-hidden="true">*</span></span>
              <span id="preference-hint" className={styles.visuallyHidden}>Wajib pilih minimal satu preferensi penjualan.</span>
              <div
                className={styles.checkRow}
                role="group"
                aria-labelledby="preference-label"
                aria-describedby={errors.preference ? "preference-error" : "preference-hint"}
              >
                <label className={styles.check}>
                  <input type="checkbox" checked={values.allowCod} onChange={(event) => setField("allowCod", event.target.checked)} />
                  Pertemuan Publik (COD)
                </label>
                <label className={styles.check}>
                  <input type="checkbox" checked={values.allowShipping} onChange={(event) => setField("allowShipping", event.target.checked)} />
                  Pengantaran (Ekspedisi)
                </label>
              </div>
              {errors.preference && <span id="preference-error" className={styles.error} role="alert">{errors.preference}</span>}
            </div>
          </fieldset>
        </div>

        {Object.keys(errors).length > 0 && (
          <p className={styles.error} role="alert">Periksa kembali isian yang ditandai.</p>
        )}
        {submitError && <p className={styles.error} role="alert">{submitError}</p>}

        <button type="submit" className={isEdit ? styles.submitEdit : styles.submitBtn} disabled={submitting}>
          {submitting ? (progress ?? "Menyimpan…") : isEdit ? "Simpan Perubahan" : "Terbitkan Tawaran"}
        </button>
      </form>
    </div>
  );
}
