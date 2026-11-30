import Image from "next/image";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/guards";
import { homeByRole } from "@/lib/auth/routes";
import { Logo } from "@/components/brand/logo";
import { LoginForm } from "./login-form";
import styles from "./login.module.css";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(homeByRole[user.role]);

  return (
    <main className={styles.loginPage}>
      <div className={styles.desktopWrapper}>
        {/* Desktop left brand panel (red) */}
        <div className={styles.brandPanel}>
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
        </div>

        {/* Mobile brand header (red) */}
        <div className={styles.mobileBrandHeader}>
          <div className={styles.mobileCharacterFloat}>
            <span className={`${styles.characterDecoration} ${styles.decorationOne}`} aria-hidden="true" />
            <span className={`${styles.characterDecoration} ${styles.decorationTwo}`} aria-hidden="true" />
            <span className={`${styles.characterDecoration} ${styles.decorationThree}`} aria-hidden="true" />
            <span className={`${styles.characterDecoration} ${styles.decorationFour}`} aria-hidden="true" />
            <Image
              src="/assets/student-character-3d.png"
              alt="Mahasiswa Universitas Sangga Buana YPKP menyapa di ConCordia"
              width={185}
              height={196}
              className={styles.mobileCharacterImage}
              priority
            />
          </div>
          <h2 className={styles.mobileBrandHeading}>
            Selamat Datang di <span className={styles.brandHighlight}>Concordia</span>
          </h2>
        </div>

        {/* Form panel */}
        <div className={styles.formPanel}>
          <div className={styles.formInner}>
            {/* Logo above form on desktop and mobile */}
            <div className={styles.formLogoArea}>
              <Logo variant="full" size={72} />
            </div>
            <LoginForm />
          </div>
        </div>
      </div>
    </main>
  );
}
