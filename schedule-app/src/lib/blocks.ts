import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../firebase";
import type { Block, BlockInput } from "../types";

const blocksCol = (uid: string) => collection(db, "users", uid, "blocks");

// Realtime subscription to a user's manual blocks. Returns an unsubscribe fn.
export function subscribeBlocks(uid: string, cb: (blocks: Block[]) => void) {
  return onSnapshot(blocksCol(uid), (snap) => {
    const blocks: Block[] = snap.docs.map((d) => {
      const data = d.data() as Omit<Block, "id">;
      return { ...data, id: d.id, source: "manual" };
    });
    cb(blocks);
  });
}

export function addBlock(uid: string, data: BlockInput) {
  return addDoc(blocksCol(uid), {
    ...data,
    source: "manual",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export function updateBlock(uid: string, id: string, data: BlockInput) {
  return updateDoc(doc(db, "users", uid, "blocks", id), {
    ...data,
    updatedAt: serverTimestamp(),
  });
}

export function deleteBlock(uid: string, id: string) {
  return deleteDoc(doc(db, "users", uid, "blocks", id));
}
