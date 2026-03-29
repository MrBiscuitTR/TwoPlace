"use client";

import { useMemo } from "react";
import { useLanguage } from "@/context/LanguageContext";

export default function NotFound() {
  const { language } = useLanguage();
  const text = useMemo(
    () => (language === "tr" ? "Sayfa bulunamadi" : "Page not found"),
    [language]
  );

  return <div>{text}</div>;
}