import type { SupportedLocale } from "@superset/i18n";
import type { Locale } from "react-day-picker";
import { enUS, he } from "react-day-picker/locale";

const LOCALES: Record<SupportedLocale, Locale> = {
	en: enUS,
	he,
};

export const dayPickerLocale = (locale: string): Locale =>
	LOCALES[locale as SupportedLocale] ?? enUS;
