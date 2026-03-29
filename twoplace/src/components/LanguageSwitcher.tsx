"use client";

import React from "react";
import { useLanguage } from "@/context/LanguageContext";

type LanguageSwitcherProps = {
  className?: string;
};

export default function LanguageSwitcher({ className = "" }: LanguageSwitcherProps) {
  const { language, setLanguage } = useLanguage();
  const ariaLabel = language === "tr" ? "Dil degistirici" : "Language switcher";

  return (
    <div className={`language-switcher ${className}`.trim()} role="group" aria-label={ariaLabel}>
      <button
        type="button"
        className={`language-switcher-btn ${language === "tr" ? "active" : ""}`}
        onClick={() => setLanguage("tr")}
      >
        TR
      </button>
      <button
        type="button"
        className={`language-switcher-btn ${language === "en" ? "active" : ""}`}
        onClick={() => setLanguage("en")}
      >
        EN
      </button>
    </div>
  );
}
