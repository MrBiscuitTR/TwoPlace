"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { auth } from "@/lib/firebase";
import { useLanguage } from "@/context/LanguageContext";
import SidebarPreferences from "@/components/SidebarPreferences";

import HomeIcon from '@mui/icons-material/Home';
import SearchIcon from '@mui/icons-material/Search';
import PeopleIcon from '@mui/icons-material/People';
import SettingsIcon from '@mui/icons-material/Settings';
import InfoIcon from '@mui/icons-material/Info';
import CallIcon from '@mui/icons-material/Call';

export default function Sidebar() {
  const pathname = usePathname();
  const { language } = useLanguage();

  const labels = {
    dashboard: language === "tr" ? "Panel" : "Dashboard",
    friends: language === "tr" ? "Arkadaslar" : "Friends",
    search: language === "tr" ? "Ara" : "Search",
    calls: language === "tr" ? "Aramalar" : "Calls",
    settings: language === "tr" ? "Ayarlar" : "Settings",
    about: language === "tr" ? "Hakkinda" : "About",
    logout: language === "tr" ? "Cikis Yap" : "Log Out",
  };

  const links = [
    { href: "/dashboard", label: labels.dashboard, Icon: HomeIcon },
    { href: "/friends", label: labels.friends, Icon: PeopleIcon },
    { href: "/search", label: labels.search, Icon: SearchIcon },
    { href: "/calls", label: labels.calls, Icon: CallIcon },
    { href: "/settings", label: labels.settings, Icon: SettingsIcon },
    { href: "/about", label: labels.about, Icon: InfoIcon },
  ];

  const handleLogout = async () => {
    try {
      await auth.signOut();
    } catch (error) {
      console.error("Error while signing out:", error);
    }
  };

  return (
    <aside className="sidebar">
      <h2 className="sidebar-title">TwoPlace</h2>
      <nav className="sidebar-nav">
        {links.map(({ href, label, Icon }) => (
          <Link
            key={href}
            href={href}
            className={`sidebar-link ${pathname === href ? "active" : ""}`}
          >
            <Icon className="sidebar-link-icon" />
            <span className="sidebar-link-label">{label}</span>
          </Link>
        ))}
      </nav>
      {/* Desktop footer: preferences + logout */}
      <div className="sidebar-footer sidebar-footer--desktop">
        <SidebarPreferences />
        <button className="logout-button" onClick={handleLogout}>
          {labels.logout}
        </button>
      </div>
    </aside>
  );
}
