"use client";

import { useMemo, useState } from "react";
import { auth } from "@/lib/firebase";
import { signInWithEmailAndPassword, GoogleAuthProvider, signInWithPopup } from "firebase/auth";
import { useRouter } from "next/navigation";
import { createUserProfileIfNotExists } from "@/lib/user";
import { useLanguage } from "@/context/LanguageContext";

export default function LoginPage() {
  const router = useRouter();
  const { language } = useLanguage();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const text = useMemo(() => {
    if (language === "tr") {
      return {
        unknownError: "Bilinmeyen bir hata olustu.",
        ariaLabel: "Giris formu",
        title: "Giris Yap",
        subtitle: "Hesabina giris yap ve aramaya kaldigin yerden devam et.",
        email: "Email",
        emailPlaceholder: "ornek@email.com",
        password: "Sifre",
        passwordPlaceholder: "Sifrenizi girin",
        login: "Giris Yap",
        or: "veya",
        loginWithGoogle: "Google ile Giris",
        noAccount: "Hesabin yok mu?",
        register: "Kayit Ol",
      };
    }

    return {
      unknownError: "An unknown error occurred.",
      ariaLabel: "Login form",
      title: "Log In",
      subtitle: "Sign in and jump back into your calls.",
      email: "Email",
      emailPlaceholder: "you@example.com",
      password: "Password",
      passwordPlaceholder: "Enter your password",
      login: "Log In",
      or: "or",
      loginWithGoogle: "Continue with Google",
      noAccount: "No account yet?",
      register: "Sign Up",
    };
  }, [language]);

  const googleProvider = new GoogleAuthProvider();

  const handleEmailLogin = async () => {
    try {
      await signInWithEmailAndPassword(auth, email, password);
      router.push("/dashboard");
    } catch (e: unknown) {
      if (e && typeof e === "object" && "message" in e) {
        setError((e as { message: string }).message);
      } else {
        setError(text.unknownError);
      }
    }
  };

  const handleGoogleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider).then((result) => {
        if (!result.user) throw new Error("User is missing in signInWithPopup result");
        createUserProfileIfNotExists(result.user).then(() => {
          console.log("User profile created or already exists.");
          router.push("/dashboard");
          console.log("Signed in with Google: " + auth.currentUser?.displayName);
        }).catch((error: unknown) => {
          console.error("Error creating user profile:", error);
        });
      });

    } catch (e: unknown) {
      if (e && typeof e === "object" && "message" in e) {
        setError((e as { message: string }).message);
      } else {
        setError(text.unknownError);
      }
    }
  };

  return (
    <div className="login-page">
      <section className="login-card" aria-label={text.ariaLabel}>
        <p className="login-kicker">TwoPlace</p>
        <h1>{text.title}</h1>
        <p className="login-subtitle">{text.subtitle}</p>

        <div className="login-form">
          <label htmlFor="email">{text.email}</label>
          <input
            id="email"
            type="email"
            placeholder={text.emailPlaceholder}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <label htmlFor="password">{text.password}</label>
          <input
            id="password"
            type="password"
            placeholder={text.passwordPlaceholder}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        {error && <p className="login-error">{error}</p>}

        <button onClick={handleEmailLogin} className="btn-email">
          {text.login}
        </button>

        <div className="login-divider" aria-hidden="true">
          <span>{text.or}</span>
        </div>

        <button onClick={handleGoogleLogin} className="btn-google">
          {text.loginWithGoogle}
        </button>

        <p className="login-footer">
          {text.noAccount} <a href="/register">{text.register}</a>
        </p>
      </section>
    </div>
  );
}
