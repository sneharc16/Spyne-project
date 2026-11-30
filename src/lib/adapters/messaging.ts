"use client";
import type { MessagingAdapter } from "./types";

/** No real messages leave the prototype. A production adapter would call Twilio / 10DLC here. */
export const mockMessaging: MessagingAdapter = {
  async send() {
    /* intentionally a no-op */
  },
};
