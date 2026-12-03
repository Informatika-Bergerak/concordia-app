import { describe, expect, it } from "vitest";
import { categoryDisplayLabel, MAX_CATEGORY_OTHER_LENGTH } from "../src/modules/marketplace/constants";
import { validateListingForm, type ListingFormValues } from "../src/modules/marketplace/form-validation";
import { toListingDetail, toListingSummary, type ListingRow } from "../src/modules/marketplace/mappers";
import { normalizeCategoryOther } from "../src/modules/marketplace/rules";
import { createListingInputSchema, updateListingInputSchema } from "../src/modules/marketplace/schemas";

const PUBLIC_ID = "concordia/marketplace/123e4567-e89b-12d3-a456-426614174000";
const photo = { url: `https://res.cloudinary.com/demo/image/upload/${PUBLIC_ID}.jpg`, publicId: PUBLIC_ID };

const validInput = {
  title: "Gitar akustik",
  price: 450000,
  category: "OTHER" as const,
  categoryOther: "Alat musik",
  condition: "USED" as const,
  availability: "AVAILABLE" as const,
  description: "Gitar akustik masih mulus, senar baru.",
  location: "Kopo",
  allowCod: true,
  allowShipping: false,
  photos: [photo],
};

const validForm: ListingFormValues = {
  title: "Gitar akustik",
  price: "450000",
  category: "OTHER",
  categoryOther: "Alat musik",
  condition: "USED",
  availability: "AVAILABLE",
  description: "Gitar akustik masih mulus, senar baru.",
  location: "Kopo",
  allowCod: true,
  allowShipping: false,
};

const row: ListingRow = {
  id: 1,
  slug: "gitar-abc123",
  title: "Gitar akustik",
  description: "Gitar akustik masih mulus.",
  price: 450000n,
  category: "OTHER",
  categoryOther: "Alat musik",
  condition: "USED",
  availability: "AVAILABLE",
  location: "Kopo",
  allowCod: true,
  allowShipping: false,
  isActive: true,
  createdAt: new Date("2026-12-01T00:00:00Z"),
  sellerId: 7,
  seller: { name: "Penjual", jurusan: "Informatika" },
  photos: [{ url: photo.url }],
};

describe("kategori Lainnya: skema server", () => {
  it("menerima Lainnya dengan teks kategori", () => {
    expect(createListingInputSchema.safeParse(validInput).success).toBe(true);
  });

  it("menolak Lainnya tanpa teks atau hanya spasi, galat ada di categoryOther", () => {
    for (const categoryOther of [undefined, null, "", "   ", "a"]) {
      const result = createListingInputSchema.safeParse({ ...validInput, categoryOther });
      expect(result.success).toBe(false);
      if (!result.success) expect(result.error.issues[0].path).toEqual(["categoryOther"]);
    }
  });

  it("menolak teks kategori lebih panjang dari batas", () => {
    const result = createListingInputSchema.safeParse({ ...validInput, categoryOther: "x".repeat(MAX_CATEGORY_OTHER_LENGTH + 1) });
    expect(result.success).toBe(false);
  });

  it("kategori lain tidak membutuhkan teks", () => {
    const { categoryOther, ...rest } = validInput;
    void categoryOther;
    expect(createListingInputSchema.safeParse({ ...rest, category: "BOOKS" }).success).toBe(true);
  });

  it("berlaku juga untuk ubah tawaran", () => {
    const base = { ...validInput, listingId: 1, categoryOther: "" };
    expect(updateListingInputSchema.safeParse(base).success).toBe(false);
    expect(updateListingInputSchema.safeParse({ ...base, categoryOther: "Alat musik" }).success).toBe(true);
  });
});

describe("normalizeCategoryOther", () => {
  it("menyimpan teks yang dipangkas hanya untuk Lainnya", () => {
    expect(normalizeCategoryOther("OTHER", "  Alat musik ")).toBe("Alat musik");
    expect(normalizeCategoryOther("OTHER", "   ")).toBeNull();
    expect(normalizeCategoryOther("BOOKS", "Alat musik")).toBeNull();
    expect(normalizeCategoryOther("OTHER", undefined)).toBeNull();
  });
});

describe("kategori Lainnya: validasi form", () => {
  it("lolos bila teks kategori terisi", () => {
    expect(validateListingForm(validForm, [{ type: "image/png", size: 1000 }])).toEqual({});
  });

  it("galat bila teks kosong, terlalu pendek, atau terlalu panjang", () => {
    for (const categoryOther of ["", " ", "a", "x".repeat(MAX_CATEGORY_OTHER_LENGTH + 1), undefined]) {
      const errors = validateListingForm({ ...validForm, categoryOther }, [{ type: "image/png", size: 1000 }]);
      expect(errors.categoryOther).toBeTruthy();
    }
  });

  it("kategori lain tidak memeriksa teks kategori", () => {
    const errors = validateListingForm({ ...validForm, category: "FASHION", categoryOther: "" }, [{ type: "image/png", size: 1000 }]);
    expect(errors.categoryOther).toBeUndefined();
  });
});

describe("kategori Lainnya dan penanda tawaran sendiri: mapper", () => {
  it("categoryDisplayLabel", () => {
    expect(categoryDisplayLabel("OTHER", "Alat musik")).toBe("Lainnya: Alat musik");
    expect(categoryDisplayLabel("OTHER", null)).toBe("Lainnya");
    expect(categoryDisplayLabel("BOOKS", "abaikan")).toBe("Buku & Alat Kuliah");
  });

  it("detail menampilkan teks kategori", () => {
    const kategori = toListingDetail(row).details.find((d) => d.label === "Kategori");
    expect(kategori?.value).toBe("Lainnya: Alat musik");
  });

  it("ringkasan menandai tawaran milik penonton saja", () => {
    expect(toListingSummary(row, 7).isOwn).toBe(true);
    expect(toListingSummary(row, 8).isOwn).toBeUndefined();
    expect(toListingSummary(row).isOwn).toBeUndefined();
  });

  it("ringkasan tidak menambah kunci baru bila tidak relevan", () => {
    const plain = toListingSummary({ ...row, category: "BOOKS", categoryOther: null });
    expect(Object.keys(plain)).not.toContain("isOwn");
    expect(Object.keys(plain)).not.toContain("categoryOther");
  });
});
