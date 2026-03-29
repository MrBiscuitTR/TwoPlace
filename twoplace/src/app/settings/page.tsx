"use client";

import { useMemo } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useAuthStore } from "@/store/useAuthStore";
import { useLanguage } from "@/context/LanguageContext";

export default function SettingsPage() {
  // get firebase user
  useAuth();
  const { language } = useLanguage();
  const user = useAuthStore((state) => state.user);

  const text = useMemo(() => {
    if (language === "tr") {
      return {
        loading: "Yukleniyor...",
        title: "Ayarlar",
        hello: "Merhaba",
        signedIn: "e-posta adresinle giris yapmis durumdasin.",
        notReady: "Bu sayfa henuz gelistirilmedi.",
        upcoming:
          "Aramalar icin varsayilan tercihlerin, gizlilik guvenlik ayarlari ve abonelik secenekleri burada olacak.",
        follow: "Gelecek guncellemeler icin takipte kal!",
      };
    }

    return {
      loading: "Loading...",
      title: "Settings",
      hello: "Hi",
      signedIn: "you are signed in with this email address.",
      notReady: "This page is still under development.",
      upcoming:
        "Your default call preferences, privacy and security settings, and subscription options will appear here.",
      follow: "Stay tuned for upcoming updates!",
    };
  }, [language]);

  if (!user) {
    return <div>{text.loading}</div>;
  }
  const username = user.displayName;
  const usermail = user.email;
  
  return (
    <div>
      <h1>{text.title}</h1>
      <p>{text.hello} {username}, {usermail} {text.signedIn}</p>
      <p>{text.notReady}</p>
      <p>{text.upcoming}</p>
      <p>{text.follow}</p>
    </div>
  );
}