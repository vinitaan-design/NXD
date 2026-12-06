import { z } from "zod";
import { SITE } from "@/lib/site";

/** Parsing for the public school_settings rows the website reads. Bad or missing values fall back to defaults. */

const nullableText = z.string().trim().min(1).nullable().catch(null);
const nullableUrl = z.url().nullable().catch(null);

const settingsSchemas = {
  whatsapp: z.object({ link: nullableUrl, prefill: nullableText }).partial(),
  whatsapp_group: z.object({ link: nullableUrl }).partial(),
  contact: z
    .object({ legal_name: nullableText, address: nullableText, email: nullableText, whatsapp_number: nullableText, hours: nullableText })
    .partial(),
  social: z.object({ instagram_url: nullableUrl, youtube_channel_id: nullableText }).partial(),
} as const;

export interface PublicSettings {
  whatsappUrl: string;
  whatsappGroupUrl: string | null;
  contact: { legalName: string | null; address: string | null; email: string | null; whatsappNumber: string | null; hours: string | null };
  instagramUrl: string | null;
  youtubeChannelId: string;
}

const DEFAULT_CHANNEL_ID = "UCEenfAl8MxUJ3vQEqyCmXCA";

export const DEFAULT_SETTINGS: PublicSettings = {
  whatsappUrl: SITE.whatsappUrl,
  whatsappGroupUrl: null,
  contact: { legalName: null, address: null, email: null, whatsappNumber: null, hours: null },
  instagramUrl: null,
  youtubeChannelId: DEFAULT_CHANNEL_ID,
};

export function parsePublicSettings(rows: readonly { key: string; value: unknown }[]): PublicSettings {
  const byKey = new Map(rows.map((r) => [r.key, r.value]));
  const wa = settingsSchemas.whatsapp.safeParse(byKey.get("whatsapp"));
  const group = settingsSchemas.whatsapp_group.safeParse(byKey.get("whatsapp_group"));
  const contact = settingsSchemas.contact.safeParse(byKey.get("contact"));
  const social = settingsSchemas.social.safeParse(byKey.get("social"));
  const c = contact.success ? contact.data : {};
  return {
    whatsappUrl: (wa.success && wa.data.link) || DEFAULT_SETTINGS.whatsappUrl,
    whatsappGroupUrl: (group.success && group.data.link) || null,
    contact: {
      legalName: c.legal_name ?? null,
      address: c.address ?? null,
      email: c.email ?? null,
      whatsappNumber: c.whatsapp_number ?? null,
      hours: c.hours ?? null,
    },
    instagramUrl: (social.success && social.data.instagram_url) || null,
    youtubeChannelId: (social.success && social.data.youtube_channel_id) || DEFAULT_CHANNEL_ID,
  };
}


export const PUBLIC_SETTING_KEYS = Object.keys(settingsSchemas) as readonly (keyof typeof settingsSchemas)[];
