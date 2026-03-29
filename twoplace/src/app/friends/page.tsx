"use client";

import { useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth, db } from "@/lib/firebase";
import { doc, getDoc } from "firebase/firestore";
import type { UserProfile } from "@/lib/types";
import { fetchFriendProfiles, removeFriend } from "../search/friends";
import Image from "next/image";
import { useCall } from "@/context/Callcontext";
import { useLanguage } from "@/context/LanguageContext";
import PersonRemoveIcon from "@mui/icons-material/PersonRemove";
import CallIcon from "@mui/icons-material/Call";

export default function FriendsPage() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [friendProfiles, setFriendProfiles] = useState<UserProfile[]>([]);
  const { startCall } = useCall();
  const { language } = useLanguage();

  const text = useMemo(() => {
    if (language === "tr") {
      return { title: "Arkadaşların", none: "Henüz arkadaşın yok.", call: "Ara", remove: "Sil" };
    }
    return { title: "Your Friends", none: "You don't have any friends yet.", call: "Call", remove: "Remove" };
  }, [language]);

  async function handleRemoveFriend(friendUid: string) {
    if (!user) return;
    await removeFriend(user.uid, friendUid);
    const userDoc = await getDoc(doc(db, "users", user.uid));
    if (userDoc.exists()) {
      setUser(userDoc.data() as UserProfile);
      setFriendProfiles((prev) => prev.filter((f) => f.uid !== friendUid));
    }
  }

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) { setUser(null); setFriendProfiles([]); return; }
      const userDoc = await getDoc(doc(db, "users", firebaseUser.uid));
      if (!userDoc.exists()) { setUser(null); setFriendProfiles([]); return; }
      const userData = userDoc.data() as UserProfile;
      setUser(userData);
      if (!userData.friends || Object.keys(userData.friends).length === 0) { setFriendProfiles([]); return; }
      const profiles = await fetchFriendProfiles(Object.keys(userData.friends));
      setFriendProfiles(profiles);
    });
    return () => unsubscribe();
  }, []);

  return (
    <div className="friends-page">
      <h1 className="friends-page-title">{text.title}</h1>
      {friendProfiles.length === 0 ? (
        <p className="dash-empty">{text.none}</p>
      ) : (
        <div className="person-list">
          {friendProfiles.map((friend) => (
            <div key={friend.uid} className="person-card">
              <div className="person-avatar">
                {friend.photoURL ? (
                  <Image src={friend.photoURL} alt={friend.displayName || friend.username}
                    width={44} height={44} style={{ borderRadius: "50%", objectFit: "cover" }} unoptimized />
                ) : (
                  <span className="person-initials">
                    {(friend.displayName || friend.username || "?").charAt(0).toUpperCase()}
                  </span>
                )}
              </div>
              <div className="person-info">
                <span className="person-name">{friend.displayName || friend.username}</span>
                <span className="person-username">@{friend.username}</span>
              </div>
              <button className="person-btn person-btn--call" onClick={() => startCall(friend.uid)}
                aria-label={text.call} title={text.call}>
                <CallIcon fontSize="small" />
              </button>
              <button className="person-btn person-btn--remove" onClick={() => handleRemoveFriend(friend.uid)}
                aria-label={text.remove} title={text.remove}>
                <PersonRemoveIcon fontSize="small" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
