export const rs = (n: number | null | undefined) =>
  "Rs " + Math.round(Number(n || 0)).toLocaleString("en-PK");

export const DAYS = [
  { key: "mon", label: "Mon" },
  { key: "tue", label: "Tue" },
  { key: "wed", label: "Wed" },
  { key: "thu", label: "Thu" },
  { key: "fri", label: "Fri" },
  { key: "sat", label: "Sat" },
  { key: "sun", label: "Sun" },
];

export const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

export function dayKeyOf(dateStr: string) {
  return DAY_KEYS[new Date(dateStr + "T12:00:00").getDay()];
}

export function todayStr() {
  const d = new Date();
  const tz = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return tz.toISOString().slice(0, 10);
}

export function monthStr(date = new Date()) {
  return date.toISOString().slice(0, 7);
}

export function niceDate(dateStr: string | null | undefined) {
  if (!dateStr) return "—";
  return new Date(dateStr + "T12:00:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function floorLabel(floor: string | null | undefined) {
  if (!floor) return "";
  return floor === "ground" ? "Ground floor" : `${floor} floor`;
}

// Build a WhatsApp link for a Pakistani number like 0300-1234567
export function waLink(phone: string | null | undefined, message: string) {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) digits = "92" + digits.slice(1);
  if (!digits.startsWith("92")) digits = "92" + digits;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
