"use client";

import { useLayoutEffect } from "react";
import { useStore } from "@/lib/store";

/** Hands the server's firearm-orders switch (Admin → Settings) to the cart and checkout. */
export function FirearmsSync({ online }: { online: boolean }) {
  useLayoutEffect(() => {
    useStore.getState().setFirearmsOnline(online);
  }, [online]);
  return null;
}
