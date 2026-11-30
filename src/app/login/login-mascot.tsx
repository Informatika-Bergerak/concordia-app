import Image from "next/image";
import styles from "./login.module.css";

/** Animated login illustration used on the login brand panel. */
export function LoginMascot({ compact = false }: { compact?: boolean }) {
  return (
    <div className={compact ? styles.mobileMascotWrap : styles.mascotWrap}>
      <Image
        src="/assets/student-login-3d.png"
        alt="Mahasiswa Universitas Sangga Buana mengenakan jas almamater dan melambaikan tangan"
        width={936}
        height={1000}
        priority
        className={styles.mascotImage}
      />
    </div>
  );
}
