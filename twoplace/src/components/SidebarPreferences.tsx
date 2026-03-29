"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import TranslateIcon from "@mui/icons-material/Translate";
import DarkModeIcon from "@mui/icons-material/DarkMode";
import LightModeIcon from "@mui/icons-material/LightMode";
import SettingsBrightnessIcon from "@mui/icons-material/SettingsBrightness";
import CheckIcon from "@mui/icons-material/Check";
import { useLanguage } from "@/context/LanguageContext";
import { AppTheme, useTheme } from "@/context/ThemeContext";

type PanelName = "language" | "theme" | null;

export default function SidebarPreferences({ className = "" }: { className?: string }) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [openPanel, setOpenPanel] = useState<PanelName>(null);

  const { language, setLanguage } = useLanguage();
  const { theme, setTheme } = useTheme();

  const text = useMemo(() => {
    if (language === "tr") {
      return {
        languageTitle: "Dil",
        themeTitle: "Tema",
        turkish: "Türkçe",
        english: "English",
        light: "Açık",
        dark: "Koyu",
        system: "Sistem",
      };
    }
    return {
      languageTitle: "Language",
      themeTitle: "Theme",
      turkish: "Turkish",
      english: "English",
      light: "Light",
      dark: "Dark",
      system: "System",
    };
  }, [language]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (!rootRef.current) return;
      if (!rootRef.current.contains(event.target as Node)) {
        setOpenPanel(null);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const toggle = (panel: Exclude<PanelName, null>) => {
    setOpenPanel((cur) => (cur === panel ? null : panel));
  };

  const ThemeIcon = theme === "light" ? LightModeIcon : theme === "dark" ? DarkModeIcon : SettingsBrightnessIcon;

  return (
    <div ref={rootRef} className={`sidebar-prefs ${className}`.trim()}>
      {/* Language button */}
      <div className="prefs-item">
        <button
          type="button"
          className={`prefs-btn ${openPanel === "language" ? "prefs-btn--active" : ""}`}
          onClick={() => toggle("language")}
          aria-label={text.languageTitle}
          title={text.languageTitle}
        >
          <TranslateIcon fontSize="small" />
          <span className="prefs-btn-label">{language.toUpperCase()}</span>
        </button>

        {openPanel === "language" && (
          <div className="prefs-popover" role="dialog" aria-label={text.languageTitle}>
            <p className="prefs-popover-title">{text.languageTitle}</p>
            {(["tr", "en"] as const).map((lang) => (
              <button
                key={lang}
                type="button"
                className={`prefs-option ${language === lang ? "prefs-option--active" : ""}`}
                onClick={() => { setLanguage(lang); setOpenPanel(null); }}
              >
                {language === lang && <CheckIcon fontSize="inherit" className="prefs-check" />}
                {lang === "tr" ? text.turkish : text.english}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Theme button */}
      <div className="prefs-item">
        <button
          type="button"
          className={`prefs-btn ${openPanel === "theme" ? "prefs-btn--active" : ""}`}
          onClick={() => toggle("theme")}
          aria-label={text.themeTitle}
          title={text.themeTitle}
        >
          <ThemeIcon fontSize="small" />
        </button>

        {openPanel === "theme" && (
          <div className="prefs-popover" role="dialog" aria-label={text.themeTitle}>
            <p className="prefs-popover-title">{text.themeTitle}</p>
            {(["light", "dark", "system"] as AppTheme[]).map((option) => (
              <button
                key={option}
                type="button"
                className={`prefs-option ${theme === option ? "prefs-option--active" : ""}`}
                onClick={() => { setTheme(option); setOpenPanel(null); }}
              >
                {theme === option && <CheckIcon fontSize="inherit" className="prefs-check" />}
                {option === "light" ? text.light : option === "dark" ? text.dark : text.system}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
