"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import { auth, db } from "@/lib/firebase";
import {
  collection,
  query,
  where,
  getDocs,
  setDoc,
  deleteDoc,
  doc,
  Timestamp,
  serverTimestamp,
  getDoc,
} from "firebase/firestore";
import type { UserProfile, FriendRequest } from "@/lib/types";
import { useLanguage } from "@/context/LanguageContext";
import SearchIcon from "@mui/icons-material/Search";
import PersonAddIcon from "@mui/icons-material/PersonAdd";
import CheckIcon from "@mui/icons-material/Check";
import PeopleIcon from "@mui/icons-material/People";

export default function SearchPage() {
  const { language } = useLanguage();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [results, setResults] = useState<UserProfile[]>([]);
  const [sentRequests, setSentRequests] = useState<FriendRequest[]>([]);
  const [search, setSearch] = useState("");

  const text = useMemo(() => {
    if (language === "tr") {
      return {
        title: "Arkadaş Ara",
        placeholder: "Kullanıcı adı veya isim ile ara",
        noResult: "Sonuç bulunamadı.",
        startTyping: "Aramaya başlamak için yazın.",
        alreadyFriend: "Zaten arkadaşsınız",
        requestSent: "İstek gönderildi",
        sendRequest: "İstek gönder",
        undo: "Geri al",
      };
    }
    return {
      title: "Find Friends",
      placeholder: "Search by username or display name",
      noResult: "No results found.",
      startTyping: "Start typing to search for people.",
      alreadyFriend: "Already friends",
      requestSent: "Request sent",
      sendRequest: "Add friend",
      undo: "Undo",
    };
  }, [language]);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async (firebaseUser) => {
      if (!firebaseUser) {
        setUser(null);
        setAllUsers([]);
        setResults([]);
        setSentRequests([]);
        return;
      }

      const userDoc = await getDoc(doc(db, "users", firebaseUser.uid));
      if (userDoc.exists()) {
        setUser(userDoc.data() as UserProfile);
      }

      const usersSnapshot = await getDocs(collection(db, "users"));
      setAllUsers(usersSnapshot.docs.map((item) => item.data() as UserProfile));

      const sentReqQuery = query(
        collection(db, "friendRequests"),
        where("fromUid", "==", firebaseUser.uid),
        where("status", "==", "pending")
      );
      const sentReqDocs = await getDocs(sentReqQuery);
      setSentRequests(
        sentReqDocs.docs.map((item) => ({ id: item.id, ...item.data() } as FriendRequest))
      );
    });

    return () => unsubscribe();
  }, []);

  const runSearch = useCallback(
    (term: string) => {
      const normalized = term.trim().toLowerCase();
      if (!normalized) {
        setResults([]);
        return;
      }
      const filtered = allUsers
        .filter((candidate) => {
          return (
            candidate.username.toLowerCase().includes(normalized) ||
            (candidate.displayName && candidate.displayName.toLowerCase().includes(normalized))
          );
        })
        .filter((candidate) => candidate.uid !== user?.uid);
      setResults(filtered);
    },
    [allUsers, user?.uid]
  );

  useEffect(() => {
    const id = setTimeout(() => runSearch(search), 400);
    return () => clearTimeout(id);
  }, [search, runSearch]);

  const sendRequest = async (toUser: UserProfile) => {
    if (!user) return;
    // Deterministic ID prevents duplicate requests and makes cancellation reliable.
    const requestId = `${user.uid}_${toUser.uid}`;
    await setDoc(doc(db, "friendRequests", requestId), {
      id: requestId,
      fromUid: user.uid,
      fromName: user.displayName || user.username,
      toUid: toUser.uid,
      toName: toUser.displayName || toUser.username,
      status: "pending",
      sentAt: serverTimestamp() as Timestamp,
    });
    setSentRequests((prev) => [
      ...prev,
      {
        id: requestId,
        fromUid: user.uid,
        fromName: user.displayName || user.username,
        toUid: toUser.uid,
        toName: toUser.displayName || toUser.username,
        status: "pending",
        sentAt: serverTimestamp() as Timestamp,
      },
    ]);
  };

  const cancelRequest = async (requestId: string) => {
    await deleteDoc(doc(db, "friendRequests", requestId));
    setSentRequests((prev) => prev.filter((entry) => entry.id !== requestId));
  };

  const toggleRequest = (toUser: UserProfile) => {
    const existingReq = sentRequests.find((entry) => entry.toUid === toUser.uid);
    if (existingReq) {
      void cancelRequest(existingReq.id);
    } else {
      void sendRequest(toUser);
    }
  };

  const hasQuery = search.trim().length > 0;

  return (
    <div className="find-friends-page">
      <h1 className="find-friends-title">{text.title}</h1>

      <div className="find-friends-search-wrap">
        <SearchIcon className="find-friends-search-icon" />
        <input
          type="text"
          className="find-friends-input"
          placeholder={text.placeholder}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {!hasQuery && (
        <div className="find-friends-empty">
          <PeopleIcon className="find-friends-empty-icon" />
          <p>{text.startTyping}</p>
        </div>
      )}

      {hasQuery && results.length === 0 && (
        <div className="find-friends-empty">
          <PeopleIcon className="find-friends-empty-icon" />
          <p>{text.noResult}</p>
        </div>
      )}

      {results.length > 0 && (
        <ul className="find-friends-list">
          {results.map((resultUser) => {
            const isRequested = sentRequests.some((entry) => entry.toUid === resultUser.uid);
            const isFriend = Object.keys(resultUser.friends || {}).some((uid) => uid === user?.uid);
            const initials = (resultUser.displayName || resultUser.username || "?")
              .charAt(0)
              .toUpperCase();

            return (
              <li key={resultUser.uid} className="find-friends-card">
                <div className="find-friends-avatar">
                  {resultUser.photoURL ? (
                    <Image
                      src={resultUser.photoURL}
                      alt={resultUser.displayName || resultUser.username}
                      width={44}
                      height={44}
                      style={{ borderRadius: "50%", objectFit: "cover" }}
                      unoptimized
                    />
                  ) : (
                    <span className="find-friends-initials">{initials}</span>
                  )}
                </div>
                <div className="find-friends-info">
                  <span className="find-friends-name">
                    {resultUser.displayName || resultUser.username}
                  </span>
                  <span className="find-friends-username">@{resultUser.username}</span>
                </div>
                <button
                  className={`find-friends-btn ${isFriend ? "find-friends-btn--friend" : isRequested ? "find-friends-btn--sent" : "find-friends-btn--add"}`}
                  onClick={() => !isFriend && toggleRequest(resultUser)}
                  disabled={isFriend}
                >
                  {isFriend ? (
                    <><CheckIcon fontSize="inherit" /> {text.alreadyFriend}</>
                  ) : isRequested ? (
                    <><CheckIcon fontSize="inherit" /> {text.undo}</>
                  ) : (
                    <><PersonAddIcon fontSize="inherit" /> {text.sendRequest}</>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
