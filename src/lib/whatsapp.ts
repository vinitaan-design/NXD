/**
 * A wa.me link for an Indian or international number typed by a person.
 * Ten-digit numbers are treated as Indian (+91). An optional message is
 * pre-filled in the chat. Returns null when the number can't be used.
 */
export function whatsappLink(phone: string | null | undefined, text?: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  let number: string | null = null;
  if (digits.length === 10) number = `91${digits}`;
  else if (digits.length === 11 && digits.startsWith("0")) number = `91${digits.slice(1)}`;
  else if (digits.length >= 11 && digits.length <= 15) number = digits;
  if (!number) return null;
  return text ? `https://wa.me/${number}?text=${encodeURIComponent(text)}` : `https://wa.me/${number}`;
}
