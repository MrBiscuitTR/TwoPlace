"use client";

import SidebarPreferences from "@/components/SidebarPreferences";
import { auth } from "@/lib/firebase";
import { useLanguage } from "@/context/LanguageContext";

export default function MobileFooter() {
  const { language } = useLanguage();
  const logoutLabel = language === "tr" ? "Çıkış Yap" : "Log Out";

  const handleLogout = async () => {
    try {
      await auth.signOut();
    } catch (error) {
      console.error("Error while signing out:", error);
    }
  };

  return (
    <footer className="mobile-footer">
      <SidebarPreferences />
      <button className="mobile-footer-logout" onClick={handleLogout}>
        {logoutLabel}
      </button>
    </footer>
  );
}
