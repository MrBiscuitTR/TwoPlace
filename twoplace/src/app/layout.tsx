"use client";

import React, { useEffect, useState } from "react";
import { CallProvider } from "@/context/Callcontext";
import { LanguageProvider, useLanguage } from "@/context/LanguageContext";
import { ThemeProvider } from "@/context/ThemeContext";
import Sidebar from "@/components/sidebar";
import IncomingCallPopup from "@/components/IncomingCallPopup";
import MobileFooter from "@/components/MobileFooter";
import SidebarPreferences from "@/components/SidebarPreferences";
import "./globals.css";
import { onAuthStateChanged, User } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { useRouter, usePathname } from "next/navigation";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ThemeProvider>
          <LanguageProvider>
            <RootLayoutContent>{children}</RootLayoutContent>
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}

function RootLayoutContent({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { language } = useLanguage();
  const [checkingAuth, setCheckingAuth] = useState(true);

  const [user, setUser] = useState<User | null>(null);
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setCheckingAuth(false);
    });

    return () => unsubscribe();
  }, []);

  const protectedRoutes = ["/dashboard", "/call", "/friends", "/search", "/settings", "/calls"];
  const fullScreenRoutes = ["/login", "/register", "/unauthorized"];
  const isProtectedRoute = protectedRoutes.some((route) => pathname.startsWith(route));
  const isFullScreenRoute = fullScreenRoutes.some((route) => pathname.startsWith(route));
  const text =
    language === "tr"
      ? {
          loading: "Yukleniyor...",
          redirecting: "Yonlendiriliyor...",
        }
      : {
          loading: "Loading...",
          redirecting: "Redirecting...",
        };

  useEffect(() => {
    if (checkingAuth) return;
    if (isProtectedRoute && !user) {
      router.push("/login");
    }
  }, [user, checkingAuth, pathname, router, isProtectedRoute]);

  if (checkingAuth && isProtectedRoute) {
    return (
      <CallProvider>
        <div className="auth-route-shell">
          <SidebarPreferences className="auth-prefs" />
          <div className="auth-loading">{text.loading}</div>
        </div>
      </CallProvider>
    );
  }

  if (!checkingAuth && isProtectedRoute && !user) {
    return (
      <CallProvider>
        <div className="auth-route-shell">
          <SidebarPreferences className="auth-prefs" />
          <div className="auth-loading">{text.redirecting}</div>
        </div>
      </CallProvider>
    );
  }


  return (
    <CallProvider>
      {isFullScreenRoute ? (
        <div className="auth-route-shell">
          <SidebarPreferences className="auth-prefs" />
          {children}
        </div>
      ) : (
        <div className="app-layout" style={{ display: "flex", minHeight: "100vh" }}>
          <Sidebar />
          <main className="main-content" style={{ flex: 1 }}>
            {children}
          </main>
          <IncomingCallPopup />
          <MobileFooter />
        </div>
      )}
    </CallProvider>
  );
}
