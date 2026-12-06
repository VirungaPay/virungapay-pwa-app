import type { ExperienceBooking } from "./api";

const KEY = "virungapay.bookings.cache";
const UPDATED_KEY = "virungapay.bookings.updated_at";

export function cacheBookings(items: ExperienceBooking[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(items));
    window.localStorage.setItem(UPDATED_KEY, new Date().toISOString());
  } catch {
    // quota / private mode
  }
}

export function readCachedBookings(): { items: ExperienceBooking[]; updatedAt: string | null } {
  if (typeof window === "undefined") return { items: [], updatedAt: null };
  try {
    const raw = window.localStorage.getItem(KEY);
    const updatedAt = window.localStorage.getItem(UPDATED_KEY);
    if (!raw) return { items: [], updatedAt };
    const items = JSON.parse(raw) as ExperienceBooking[];
    return { items: Array.isArray(items) ? items : [], updatedAt };
  } catch {
    return { items: [], updatedAt: null };
  }
}

export function upsertCachedBooking(booking: ExperienceBooking) {
  const { items } = readCachedBookings();
  const next = [booking, ...items.filter((b) => b.id !== booking.id)];
  cacheBookings(next);
}
