"use client";

import { useMemo, useState } from "react";
import { auth, db } from "@/lib/firebase";
import { createUserWithEmailAndPassword, updateProfile } from "firebase/auth";
import { useRouter } from "next/navigation";
import { doc, setDoc } from "firebase/firestore";
import { useLanguage } from "@/context/LanguageContext";

export default function RegisterPage() {
  const router = useRouter();
  const { language } = useLanguage();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [error, setError] = useState<string | null>(null);

  const text = useMemo(() => {
    if (language === "tr") {
      return {
        requiredUsername: "Kullanıcı adı zorunlu",
        unknownError: "Bilinmeyen bir hata oluştu.",
        kicker: "TwoPlace",
        title: "Hesap Oluştur",
        subtitle: "Kaydol ve aramaya başla.",
        username: "Kullanıcı Adı",
        usernamePlaceholder: "kullanici_adi",
        email: "Email",
        emailPlaceholder: "ornek@email.com",
        password: "Şifre",
        passwordPlaceholder: "En az 6 karakter",
        submit: "Kaydol",
        hasAccount: "Zaten hesabın var mı?",
        login: "Giriş Yap",
      };
    }
    return {
      requiredUsername: "Username is required",
      unknownError: "An unknown error occurred.",
      kicker: "TwoPlace",
      title: "Create Account",
      subtitle: "Sign up and start calling.",
      username: "Username",
      usernamePlaceholder: "your_username",
      email: "Email",
      emailPlaceholder: "you@example.com",
      password: "Password",
      passwordPlaceholder: "At least 6 characters",
      submit: "Create Account",
      hasAccount: "Already have an account?",
      login: "Log In",
    };
  }, [language]);

  const handleRegister = async () => {
    if (!username.trim()) { setError(text.requiredUsername); return; }
    try {
      await createUserWithEmailAndPassword(auth, email, password);
      if (auth.currentUser) {
        await updateProfile(auth.currentUser, { displayName: username });
        await setDoc(doc(db, "users", auth.currentUser.uid), {
          username,
          displayName: username,
          email,
          uid: auth.currentUser.uid,
          friends: [],
          friendRequests: [],
        });
      }
      router.push("/dashboard");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : text.unknownError);
    }
  };

  return (
    <div className="register-page">
      <section className="register-card">
        <p className="login-kicker">{text.kicker}</p>
        <h1>{text.title}</h1>
        <p className="register-subtitle">{text.subtitle}</p>

        <div className="register-form">
          <label htmlFor="reg-username">{text.username}</label>
          <input
            id="reg-username"
            type="text"
            placeholder={text.usernamePlaceholder}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />

          <label htmlFor="reg-email">{text.email}</label>
          <input
            id="reg-email"
            type="email"
            placeholder={text.emailPlaceholder}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <label htmlFor="reg-password">{text.password}</label>
          <input
            id="reg-password"
            type="password"
            placeholder={text.passwordPlaceholder}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") void handleRegister(); }}
          />
        </div>

        {error && <p className="register-error">{error}</p>}

        <button className="btn-submit" onClick={handleRegister}>
          {text.submit}
        </button>

        <p className="register-footer">
          {text.hasAccount} <a href="/login">{text.login}</a>
        </p>
      </section>
    </div>
  );
}
