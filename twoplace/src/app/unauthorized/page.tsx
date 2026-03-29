"use client";

import { useMemo } from "react";
import { useLanguage } from "@/context/LanguageContext";

export default function Unauthorized() {
  const { language } = useLanguage();
  const text = useMemo(
    () => (language === "tr" ? "Bu aramaya erisiminiz yok." : "You are not allowed to access this call."),
    [language]
  );

  return <h1>{text}</h1>;
}
