//  lin/friends.ts
import { db } from "@/lib/firebase";
import {
  deleteDoc,
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { FriendRequest, UserProfile } from "@/lib/types";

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

// Reject a friend request.
export async function rejectRequest(requestId: string) {
  await deleteDoc(doc(db, "friendRequests", requestId));
}

// Accept a request and add both users to each other's friends map.
export async function acceptRequest(request: FriendRequest) {
  const { id, fromUid, toUid } = request;

  await updateDoc(doc(db, "friendRequests", id), {
    status: "accepted",
  });

  const fromUserRef = doc(db, "users", fromUid);
  const toUserRef = doc(db, "users", toUid);

  const fromUserDoc = await getDoc(fromUserRef);
  const toUserDoc = await getDoc(toUserRef);

  if (!fromUserDoc.exists() || !toUserDoc.exists()) return;

  const fromUserData = fromUserDoc.data() as UserProfile;
  const toUserData = toUserDoc.data() as UserProfile;

  // Friends are stored as a uid -> true map.
  const updatedFromFriends = {
    ...(fromUserData.friends || {}),
    [toUid]: true,
  };
  const updatedToFriends = {
    ...(toUserData.friends || {}),
    [fromUid]: true,
  };

  await updateDoc(fromUserRef, { friends: updatedFromFriends });
  await updateDoc(toUserRef, { friends: updatedToFriends });
}

// Remove friendship from both sides.
export async function removeFriend(userUid: string, friendUid: string) {
  const userRef = doc(db, "users", userUid);
  const friendRef = doc(db, "users", friendUid);

  const userSnap = await getDoc(userRef);
  const friendSnap = await getDoc(friendRef);

  if (!userSnap.exists() || !friendSnap.exists()) return;

  const userData = userSnap.data() as UserProfile;
  const friendData = friendSnap.data() as UserProfile;

  const updatedUserFriends = { ...(userData.friends || {}) };
  const updatedFriendFriends = { ...(friendData.friends || {}) };

  delete updatedUserFriends[friendUid];
  delete updatedFriendFriends[userUid];

  await updateDoc(userRef, { friends: updatedUserFriends });
  await updateDoc(friendRef, { friends: updatedFriendFriends });

  // Also remove stale request docs in both directions.
  const requestId1 = `${userUid}_${friendUid}`;
  const requestId2 = `${friendUid}_${userUid}`;

  await Promise.all([
    deleteDoc(doc(db, "friendRequests", requestId1)).catch(() => {}),
    deleteDoc(doc(db, "friendRequests", requestId2)).catch(() => {}),
  ]);
}

// Check current request status between two users.
export async function getFriendRequestStatus(
  fromUid: string,
  toUid: string
): Promise<FriendRequest | null> {
  const requestRef = doc(db, "friendRequests", `${fromUid}_${toUid}`);
  const snap = await getDoc(requestRef);

  if (snap.exists()) {
    return snap.data() as FriendRequest;
  } else {
    return null;
  }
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
