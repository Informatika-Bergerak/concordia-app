import styles from "./avatar.module.css";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase();
}

export function Avatar({
  name,
  src,
  size = 40,
}: {
  name: string;
  src?: string | null;
  size?: number;
}) {
  const photoSrc = src?.trim();
  if (photoSrc) {
    return (
      /* ponytail: fallback onError ke inisial tidak dipakai agar Avatar tetap Server-Component-safe. */
      /* URL berasal dari metadata foto profil yang sudah divalidasi server. */
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={photoSrc}
        alt=""
        aria-hidden="true"
        className={styles.avatarImage}
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <span
      className={styles.avatar}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}