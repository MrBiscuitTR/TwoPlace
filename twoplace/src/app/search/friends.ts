//  lib/friends.ts
import { auth, db } from "@/lib/firebase";
import {
  deleteDoc,
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
} from "firebase/firestore";
import { FriendRequest, UserProfile } from "@/lib/types";

// ── helpers ────────────────────────────────────────────────────────────────

async function getIdToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error("Not authenticated");
  return user.getIdToken();
}

async function apiFetch(path: string, body: Record<string, unknown>) {
  const token = await getIdToken();
  const res = await fetch(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { error?: string }).error ?? `HTTP ${res.status}`);
  }
  return res.json();
}

// ── public API ─────────────────────────────────────────────────────────────

// Send a friend request or cancel an existing one.
export async function toggleFriendRequest(
  fromUid: string,
  fromName: string,
  toUid: string,
  toName: string
) {
  const requestRef = doc(db, "friendRequests", `${fromUid}_${toUid}`);
  const docSnapshot = await getDoc(requestRef);

  if (docSnapshot.exists()) {
    await deleteDoc(requestRef);
  } else {
    await setDoc(requestRef, {
      fromUid,
      fromName,
      toUid,
      toName,
      status: "pending",
      sentAt: serverTimestamp(),
    });
  }
}

// Reject a friend request (recipient only — enforced by Firestore rules).
export async function rejectRequest(requestId: string) {
  await deleteDoc(doc(db, "friendRequests", requestId));
}

// Accept a request — delegated to the server so the friends map is written
// by a trusted principal, not by the client.
export async function acceptRequest(request: FriendRequest) {
  await apiFetch("/api/friends/accept", { requestId: request.id });
}

// Remove friendship from both sides — delegated to the server for the same
// reason: clients must never write another user's friends map.
export async function removeFriend(userUid: string, friendUid: string) {
  // userUid is ignored — the server derives it from the verified ID token.
  await apiFetch("/api/friends/remove", { friendUid });
}

// Check current request status between two users.
export async function getFriendRequestStatus(
  fromUid: string,
  toUid: string
): Promise<FriendRequest | null> {
  const requestRef = doc(db, "friendRequests", `${fromUid}_${toUid}`);
  const snap = await getDoc(requestRef);
  return snap.exists() ? (snap.data() as FriendRequest) : null;
}

// Load friend profile documents by uid list.
export async function fetchFriendProfiles(friendUIDs: string[]): Promise<UserProfile[]> {
  const profiles: UserProfile[] = [];
  for (const uid of friendUIDs) {
    const docRef = doc(db, "users", uid);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      profiles.push(docSnap.data() as UserProfile);
    }
  }
  return profiles;
}
