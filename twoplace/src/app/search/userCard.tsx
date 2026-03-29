"use client";

import { useEffect, useState } from "react";
import { toggleFriendRequest, getFriendRequestStatus } from "./friends";
import type { FriendRequest } from "@/lib/types";
import { useLanguage } from "@/context/LanguageContext";

export default function UserCard({
  currentUserUid,
  currentUserName,
  targetUser,
}: {
  currentUserUid: string;
  currentUserName: string;
  targetUser: { uid: string; displayName: string };
}) {
  const { language } = useLanguage();
  const [friendRequest, setFriendRequest] = useState<FriendRequest | null>(null);

  const text =
    language === "tr"
      ? {
          cancel: "Istegi Geri Cek",
          send: "Istek Gonder",
        }
      : {
          cancel: "Undo Request",
          send: "Send Request",
        };

  useEffect(() => {
    getFriendRequestStatus(currentUserUid, targetUser.uid).then(setFriendRequest);
  }, [currentUserUid, targetUser.uid]);

  const handleClick = async () => {
    await toggleFriendRequest(currentUserUid, currentUserName, targetUser.uid, targetUser.displayName);
    const updated = await getFriendRequestStatus(currentUserUid, targetUser.uid);
    setFriendRequest(updated);
  };

  return (
    <div className="user-card">
      <p>{targetUser.displayName}</p>
      <button onClick={handleClick}>
        {friendRequest?.status === "pending" ? text.cancel : text.send}
      </button>
    </div>
  );
}
