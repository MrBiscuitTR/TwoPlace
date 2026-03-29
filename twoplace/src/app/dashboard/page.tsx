"use client";

import { useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  updateDoc,
  where,
} from "firebase/firestore";

import { auth, db } from "@/lib/firebase";
import type { UserProfile, FriendRequest } from "@/lib/types";
import { acceptRequest, rejectRequest, removeFriend, fetchFriendProfiles } from "../search/friends";

import Image from "next/image";
import { useCall } from "@/context/Callcontext";
import { useLanguage } from "@/context/LanguageContext";
import { useRouter } from "next/navigation";

import PersonRemoveIcon from "@mui/icons-material/PersonRemove";
import CallIcon from "@mui/icons-material/Call";

export default function DashboardPage() {
  const router = useRouter();
  const { startCall } = useCall();
  const { language } = useLanguage();

  const [user, setUser] = useState<UserProfile | null>(null);
  const [friendProfiles, setFriendProfiles] = useState<UserProfile[]>([]);
  const [requests, setRequests] = useState<FriendRequest[]>([]);

  const text = useMemo(() => {
    if (language === "tr") {
      return {
        welcome: "Hoş geldin",
        friends: "Arkadaşlar",
        noFriends: "Henüz arkadaşın yok.",
        incomingRequests: "Gelen Arkadaş İstekleri",
        noPendingRequests: "Bekleyen istek yok.",
        approve: "Onayla",
        reject: "Reddet",
        acceptFailed: "Arkadaşlık isteği kabul edilemedi. Lütfen tekrar deneyin.",
        call: "Ara",
        remove: "Sil",
      };
    }
    return {
      welcome: "Welcome",
      friends: "Friends",
      noFriends: "You have no friends yet.",
      incomingRequests: "Incoming Friend Requests",
      noPendingRequests: "No pending requests.",
      approve: "Approve",
      reject: "Reject",
      acceptFailed: "Could not accept the friend request. Please try again.",
      call: "Call",
      remove: "Remove",
    };
  }, [language]);

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) { router.push("/login"); return; }
      const userDoc = await getDoc(doc(db, "users", firebaseUser.uid));
      if (!userDoc.exists()) return;
      const userData = userDoc.data() as UserProfile;
      setUser(userData);
      const profiles = await fetchFriendProfiles(Object.keys(userData.friends || {}));
      setFriendProfiles(profiles);
    });
    return () => unsubscribeAuth();
  }, [router]);

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(console.error);
    }
  }, []);

  useEffect(() => {
    if (!user?.uid) return;
    const reqQuery = query(
      collection(db, "friendRequests"),
      where("toUid", "==", user.uid),
      where("status", "==", "pending")
    );
    const unsubscribeRequests = onSnapshot(reqQuery, (snapshot) => {
      setRequests(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as FriendRequest)));
    });
    const unsubscribeUser = onSnapshot(doc(db, "users", user.uid), (docSnap) => {
      if (!docSnap.exists()) return;
      const updatedUser = docSnap.data() as UserProfile;
      setUser(updatedUser);
      fetchFriendProfiles(Object.keys(updatedUser.friends || {})).then(setFriendProfiles);
    });
    return () => { unsubscribeRequests(); unsubscribeUser(); };
  }, [user?.uid]);

  async function handleAcceptRequest(request: FriendRequest) {
    if (!user) return;
    try {
      await acceptRequest(request);
    } catch (error) {
      console.error("Error while accepting friend request:", error);
      try {
        await updateDoc(doc(db, "friendRequests", request.id), { status: "pending" });
      } catch (revertError) {
        console.error("Error rolling back:", revertError);
      }
      alert(text.acceptFailed);
    }
  }

  return (
    <div className="dash-page">
      <h1 className="dash-welcome">{text.welcome}, {user?.displayName || "..."}</h1>

      <section className="dash-section">
        <h2 className="dash-section-title">{text.friends}</h2>
        {friendProfiles.length === 0 ? (
          <p className="dash-empty">{text.noFriends}</p>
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
                <button className="person-btn person-btn--remove" onClick={() => removeFriend(user!.uid, friend.uid)}
                  aria-label={text.remove} title={text.remove}>
                  <PersonRemoveIcon fontSize="small" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="dash-section">
        <h2 className="dash-section-title">{text.incomingRequests}</h2>
        {requests.length === 0 && <p className="dash-empty">{text.noPendingRequests}</p>}
        <div className="request-list">
          {requests.map((req) => (
            <div key={req.id} className="request-card">
              <div className="request-info">
                <span className="person-name">{req.fromName}</span>
                <span className="person-username">@{req.fromUid}</span>
              </div>
              <div className="request-actions">
                <button className="req-btn req-btn--accept" onClick={() => handleAcceptRequest(req)}>
                  {text.approve}
                </button>
                <button className="req-btn req-btn--reject" onClick={() => rejectRequest(req.id)}>
                  {text.reject}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
