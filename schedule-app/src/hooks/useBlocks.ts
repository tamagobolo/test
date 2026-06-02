import { useEffect, useState } from "react";
import { subscribeBlocks } from "../lib/blocks";
import type { Block } from "../types";

// Live list of the user's manual blocks from Firestore.
export function useBlocks(uid: string | undefined): Block[] {
  const [blocks, setBlocks] = useState<Block[]>([]);

  useEffect(() => {
    if (!uid) {
      setBlocks([]);
      return;
    }
    const unsub = subscribeBlocks(uid, setBlocks);
    return unsub;
  }, [uid]);

  return blocks;
}
