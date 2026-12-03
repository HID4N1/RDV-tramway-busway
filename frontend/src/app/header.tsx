import Image from "next/image";
import Link from "next/link";

import styles from "./header.module.css";

export default function Header() {
  return (
    <header className={styles["app-header"]}>
      <div className={styles["header-container"]}>
        <div className={styles["header-left"]}>
          <Link href="/" className={styles["logo-main"]}>
            <Image
              src="/landing/images/Logo_Casa_Tram-Bus.png"
              alt="Casa Tramway et Busway"
              width={160}
              height={48}
              priority
            />
          </Link>
        </div>
        <div className={styles["header-right"]}>
          <Link href="/login" className={styles["header-login-btn"]}>
            Se connecter
          </Link>
        </div>
      </div>
    </header>
  );
}
