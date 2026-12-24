import { redirect } from "next/navigation";
import Image from "next/image";
import { getCurrentUser } from "@/lib/auth/guards";
import { Logo } from "@/components/brand/logo";
import { ChangePasswordForm } from "./change-password-form";
import styles from "../login/login.module.css";

export default async function ChangePasswordPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <main className={styles.loginPage}>
      <div className={styles.desktopWrapper}>
        <section className={styles.brandPanel} aria-label="Tentang ConCordia">
          <div className={styles.brandContent}>
            <div className={styles.characterFloat}>
              <span className={`${styles.characterDecoration} ${styles.decorationOne}`} aria-hidden="true" />
              <span className={`${styles.characterDecoration} ${styles.decorationTwo}`} aria-hidden="true" />
              <span className={`${styles.characterDecoration} ${styles.decorationThree}`} aria-hidden="true" />
              <span className={`${styles.characterDecoration} ${styles.decorationFour}`} aria-hidden="true" />
              <Image
                src="/assets/student-character-3d.png"
                alt="Mahasiswa Universitas Sangga Buana YPKP menyapa di ConCordia"
                width={290}
                height={307}
                className={styles.characterImage}
                priority
              />
            </div>
            <h2 className={styles.brandHeading}>
              Selamat Datang di <span className={styles.brandHighlight}>Concordia</span>
            </h2>
            <p className={styles.brandTagline}>
              Platform komunitas kampus terpadu untuk mahasiswa, dosen, dan staff.
            </p>
          </div>
        </section>

        <section className={styles.mobileBrandHeader} aria-label="ConCordia">
          <div className={styles.mobileCharacterFloat}>
            <span className={`${styles.characterDecoration} ${styles.decorationOne}`} aria-hidden="true" />
            <span className={`${styles.characterDecoration} ${styles.decorationTwo}`} aria-hidden="true" />
            <span className={`${styles.characterDecoration} ${styles.decorationThree}`} aria-hidden="true" />
            <span className={`${styles.characterDecoration} ${styles.decorationFour}`} aria-hidden="true" />
            <Image
              src="/assets/student-character-3d.png"
              alt="Mahasiswa ConCordia"
              width={185}
              height={196}
              className={styles.mobileCharacterImage}
              priority
            />
          </div>
          <h2 className={styles.mobileBrandHeading}>
            Selamat Datang di <span className={styles.brandHighlight}>Concordia</span>
          </h2>
        </section>

        <section className={styles.formPanel} aria-label="Form ganti password">
          <div className={styles.formInner}>
            <div className={styles.formLogoArea}>
              <Logo variant="full" size={72} />
            </div>
            <ChangePasswordForm forced={user.mustChangePassword} role={user.role} />
          </div>
        </section>
      </div>
    </main>
  );
}
