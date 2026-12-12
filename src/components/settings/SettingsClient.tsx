"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Bell,
  ChevronDown,
  KeyRound,
  Languages,
  LogIn,
  LogOut,
  Moon,
  Sparkles,
  Sun,
  UserCircle,
  Wind,
} from "lucide-react";
import PasswordChangeForm, {
  type PasswordAction,
} from "@/components/settings/PasswordChangeForm";
import TeacherPermissionsSection from "@/components/settings/TeacherPermissionsSection";
import { useGamification } from "@/components/gamification/GamificationProvider";
import { usePageTransition } from "@/components/layout/PageTransitionProvider";
import { useSitePreferences } from "@/components/settings/SitePreferencesProvider";
import type {
  TeacherFeedbackView,
  TeacherPermissionView,
} from "@/lib/supabase/types";
import type { TeacherPermissionAction } from "@/app/ayarlar/actions";

type SignOutAction = () => Promise<void>;

interface SettingsClientProps {
  accountAvailable: boolean;
  email?: string;
  feedback: TeacherFeedbackView[];
  isAuthed: boolean;
  isTeacher: boolean;
  passwordAction: PasswordAction;
  permissions: TeacherPermissionView[];
  revokeTeacherPermissionAction: TeacherPermissionAction;
  saveTeacherPermissionAction: TeacherPermissionAction;
  signOutAction: SignOutAction;
  teacherCode?: string | null;
}

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ${
        checked ? "bg-primary" : "bg-slate-300"
      }`}
    >
      <span
        className={`inline-block h-6 w-6 rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

export default function SettingsClient({
  accountAvailable,
  email,
  feedback,
  isAuthed,
  isTeacher,
  passwordAction,
  permissions,
  revokeTeacherPermissionAction,
  saveTeacherPermissionAction,
  signOutAction,
  teacherCode,
}: SettingsClientProps) {
  const {
    copy,
    direction,
    language,
    theme,
    toggleLanguage,
    toggleTheme,
  } = useSitePreferences();
  const { toastsEnabled, toggleToasts } = useGamification();
  const { transitionsEnabled, toggleTransitions } = usePageTransition();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const labels = copy.settings;

  return (
    <div
      className={`mx-auto w-full max-w-2xl px-4 py-6 sm:px-6 sm:py-8 ${
        language === "ar" ? "font-arabic" : ""
      }`}
      dir={direction}
    >
      <div className="mb-5">
        <h1 className="text-2xl font-black tracking-tight text-primary">
          {labels.title}
        </h1>
        <p className="mt-0.5 text-xs text-surface-muted sm:text-sm">
          {labels.subtitle}
        </p>
      </div>

      <div className="space-y-4">
        {/* 1. GÖRÜNÜM & TERCİHLER (Tek kompakt modern kart) */}
        <section className="overflow-hidden rounded-2xl border border-cream-border bg-white shadow-xs">
          <div className="border-b border-slate-100 bg-surface/60 px-4 py-2.5">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-surface-muted">
              {language === "ar" ? "التفضيلات والمظهر" : "Görünüm ve Tercihler"}
            </h2>
          </div>

          <div className="divide-y divide-slate-100">
            {/* Site Dili */}
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-light text-primary">
                  <Languages className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">
                    {labels.languageTitle}
                  </p>
                  <p className="truncate text-[11px] text-surface-muted">
                    {language === "ar" ? labels.arabic : labels.turkish}
                  </p>
                </div>
              </div>

              <div
                role="group"
                aria-label={labels.languageTitle}
                className="flex shrink-0 rounded-xl bg-slate-100 p-0.5"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (language !== "tr") toggleLanguage();
                  }}
                  aria-pressed={language === "tr"}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                    language === "tr"
                      ? "bg-primary text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  TR
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (language !== "ar") toggleLanguage();
                  }}
                  aria-pressed={language === "ar"}
                  className={`font-arabic rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                    language === "ar"
                      ? "bg-primary text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  عربي
                </button>
              </div>
            </div>

            {/* Tema */}
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                  {theme === "dark" ? (
                    <Moon className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Sun className="h-4 w-4" aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">
                    {labels.themeTitle}
                  </p>
                  <p className="truncate text-[11px] text-surface-muted">
                    {theme === "dark" ? labels.dark : labels.light}
                  </p>
                </div>
              </div>

              <div
                role="group"
                aria-label={labels.themeTitle}
                className="flex shrink-0 rounded-xl bg-slate-100 p-0.5"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (theme !== "light") toggleTheme();
                  }}
                  aria-pressed={theme === "light"}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                    theme === "light"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                  {labels.light}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (theme !== "dark") toggleTheme();
                  }}
                  aria-pressed={theme === "dark"}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                    theme === "dark"
                      ? "bg-ink text-white shadow-xs"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                  {labels.dark}
                </button>
              </div>
            </div>

            {/* XP & Rozet Bildirimleri */}
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">
                    {labels.gamificationTitle}
                  </p>
                  <p className="truncate text-[11px] text-surface-muted">
                    {toastsEnabled
                      ? labels.gamificationEnabled
                      : labels.gamificationDisabled}
                  </p>
                </div>
              </div>
              <ToggleSwitch
                checked={toastsEnabled}
                onChange={toggleToasts}
                label={labels.gamificationTitle}
              />
            </div>

            {/* Sayfa Geçiş Perdesi */}
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                  <Wind className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900">
                    {labels.transitionTitle}
                  </p>
                  <p className="truncate text-[11px] text-surface-muted">
                    {transitionsEnabled
                      ? labels.transitionEnabled
                      : labels.transitionDisabled}
                  </p>
                </div>
              </div>
              <ToggleSwitch
                checked={transitionsEnabled}
                onChange={toggleTransitions}
                label={labels.transitionTitle}
              />
            </div>
          </div>
        </section>

        {/* 2. ÖĞRETMEN KODU / ÖĞRETMEN BAĞLANTISI */}
        {accountAvailable && isAuthed && (
          <TeacherPermissionsSection
            feedback={feedback}
            isTeacher={isTeacher}
            permissions={permissions}
            revokeAction={revokeTeacherPermissionAction}
            saveAction={saveTeacherPermissionAction}
            teacherCode={teacherCode}
          />
        )}

        {/* 3. HESAP (Kompakt + Açılır-Kapanır Şifre Değiştir) */}
        <section className="overflow-hidden rounded-2xl border border-cream-border bg-white shadow-xs">
          <div className="border-b border-slate-100 bg-surface/60 px-4 py-2.5">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-surface-muted">
              {labels.accountTitle}
            </h2>
          </div>

          {!accountAvailable ? (
            <p className="m-4 rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
              {labels.accountUnavailable}
            </p>
          ) : !isAuthed ? (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-light text-primary">
                  <UserCircle className="h-4 w-4" aria-hidden="true" />
                </span>
                <p className="text-xs font-medium text-surface-muted">
                  {labels.signInRequired}
                </p>
              </div>
              <Link
                href="/giris"
                className="inline-flex items-center gap-1.5 rounded-xl bg-gold px-4 py-2 text-xs font-bold text-ink transition-colors hover:bg-gold-light"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                {labels.signIn}
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {/* Oturum & Çıkış Satırı */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-light text-primary">
                    <UserCircle className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-surface-muted">
                      {labels.signedInAs}
                    </p>
                    <p className="truncate text-sm font-bold text-slate-900">
                      {email || "—"}
                    </p>
                  </div>
                </div>

                <form action={signOutAction}>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 transition-colors hover:bg-red-100"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    {labels.signOut}
                  </button>
                </form>
              </div>

              {/* Açılır-Kapanır Şifre Değiştir */}
              <div>
                <button
                  type="button"
                  onClick={() => setPasswordOpen((prev) => !prev)}
                  aria-expanded={passwordOpen}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-surface/60"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                      <KeyRound className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="text-sm font-bold text-slate-900">
                      {language === "ar" ? "تغيير كلمة المرور" : "Şifreyi Değiştir"}
                    </span>
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-slate-400 transition-transform duration-200 ${
                      passwordOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {passwordOpen && (
                  <div className="border-t border-slate-100 bg-surface/40 px-4 pb-4 pt-1">
                    <PasswordChangeForm action={passwordAction} />
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

