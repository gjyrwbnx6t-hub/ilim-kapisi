"use client";

import { useActionState } from "react";
import Link from "next/link";
import {
  KeyRound,
  Lock,
  LockOpen,
  MessageSquareText,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type {
  TeacherFeedbackView,
  TeacherPermissionView,
} from "@/lib/supabase/types";
import type {
  TeacherPermissionAction,
  TeacherPermissionActionState,
} from "@/app/ayarlar/actions";
import { useSitePreferences } from "@/components/settings/SitePreferencesProvider";

interface TeacherPermissionsSectionProps {
  feedback: TeacherFeedbackView[];
  isTeacher: boolean;
  permissions: TeacherPermissionView[];
  revokeAction: TeacherPermissionAction;
  saveAction: TeacherPermissionAction;
  teacherCode?: string | null;
}

const initialState: TeacherPermissionActionState = {};

function formatDate(iso: string, locale: string) {
  return new Date(iso).toLocaleDateString(locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function PermissionMessage({ state }: { state: TeacherPermissionActionState }) {
  if (state.error) {
    return (
      <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-600">
        {state.error}
      </p>
    );
  }

  if (state.message) {
    return (
      <p className="rounded-lg bg-primary-light px-3 py-2 text-sm font-medium text-primary">
        {state.message}
      </p>
    );
  }

  return null;
}

function PermissionCard({
  permission,
  revokeAction,
}: {
  permission: TeacherPermissionView;
  revokeAction: TeacherPermissionAction;
}) {
  const { language } = useSitePreferences();
  const locale = language === "ar" ? "ar-JO" : "tr-TR";
  const [revokeState, revokeFormAction, revokePending] = useActionState(
    revokeAction,
    initialState,
  );

  return (
    <article className="rounded-lg border border-slate-200 bg-slate-50 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-bold text-slate-900">
            {permission.teacher_name || "Öğretmen"}
          </h3>
          <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-surface-muted">
            {permission.teacher_code || permission.teacher_id}
          </p>
          <p className="mt-2 text-xs text-surface-muted">
            Bağlantı tarihi: {formatDate(permission.updated_at, locale)}
          </p>
        </div>
        <form action={revokeFormAction}>
          <input type="hidden" name="permission_id" value={permission.id} />
          <button
            type="submit"
            disabled={revokePending}
            className="inline-flex items-center gap-2 rounded-lg border border-red-100 bg-white px-3 py-2 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Kaldır
          </button>
        </form>
      </div>

      {/* Öğretmenin bu öğrenci için açtığı bölüm izinleri */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${
            permission.allow_usul_fiqh
              ? "bg-primary-light text-primary"
              : "bg-slate-200/80 text-slate-600"
          }`}
        >
          {permission.allow_usul_fiqh ? (
            <LockOpen className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          Usûl-i Fıkıh: {permission.allow_usul_fiqh ? "Açık" : "Kilitli"}
        </span>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${
            permission.allow_usul_din
              ? "bg-primary-light text-primary"
              : "bg-slate-200/80 text-slate-600"
          }`}
        >
          {permission.allow_usul_din ? (
            <LockOpen className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          Usûl-i Dîn: {permission.allow_usul_din ? "Açık" : "Kilitli"}
        </span>
      </div>

      <p className="mt-3 text-xs font-medium text-surface-muted">
        Çalışma ve ilerleme bilgileriniz bu öğretmenle otomatik olarak paylaşılır.
      </p>

      <div className="mt-2">
        <PermissionMessage state={revokeState} />
      </div>
    </article>
  );
}

export default function TeacherPermissionsSection({
  feedback,
  isTeacher,
  permissions,
  revokeAction,
  saveAction,
  teacherCode,
}: TeacherPermissionsSectionProps) {
  const { language } = useSitePreferences();
  const locale = language === "ar" ? "ar-JO" : "tr-TR";
  const [state, formAction, pending] = useActionState(saveAction, initialState);

  if (isTeacher) {
    return (
      <section className="overflow-hidden rounded-2xl border border-cream-border bg-white shadow-xs">
        <div className="border-b border-slate-100 bg-surface/60 px-4 py-2.5">
          <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-surface-muted">
            Öğretmen Kodunuz
          </h2>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-800">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <code className="block text-base font-black tracking-widest text-primary">
                {teacherCode || "Kod oluşturulmadı"}
              </code>
              <p className="text-[11px] text-surface-muted">
                Öğrenciler bu kodla size bağlanır
              </p>
            </div>
          </div>
          <Link
            href="/panel"
            className="inline-flex items-center gap-1.5 rounded-xl bg-ink px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-ink-light"
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Öğretmen Paneli
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-cream-border bg-white shadow-xs">
      <div className="border-b border-slate-100 bg-surface/60 px-4 py-2.5">
        <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-surface-muted">
          Öğretmen Bağlantısı
        </h2>
      </div>
      <div className="p-4">
        <p className="text-xs leading-relaxed text-surface-muted">
          Öğretmen kodunu girerek öğretmeninize bağlanın. Bağlandığınızda
          ilerleme bilgileriniz öğretmeninizle paylaşılır ve öğretmeniniz
          panelinden bölüm erişimlerinizi açabilir.
        </p>

        <form action={formAction} className="mt-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="teacher_code"
              name="teacher_code"
              type="text"
              autoCapitalize="characters"
              autoComplete="off"
              aria-label="Öğretmen Kodu"
              placeholder="Öğretmen Kodu (ÖRN: A1B2C3D4)"
              className="flex-1 rounded-xl border border-slate-200 bg-surface px-3.5 py-2 text-sm font-bold uppercase tracking-wide text-slate-900 outline-none transition-colors focus:border-primary"
            />
            <button
              type="submit"
              disabled={pending}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-primary-dark disabled:opacity-50"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              {pending ? "Bağlanıyor..." : "Öğretmene Bağlan"}
            </button>
          </div>
          <div className="mt-2">
            <PermissionMessage state={state} />
          </div>
        </form>

        {permissions.length > 0 && (
          <div className="mt-4 space-y-2.5">
            {permissions.map((permission) => (
              <PermissionCard
                key={permission.id}
                permission={permission}
                revokeAction={revokeAction}
              />
            ))}
          </div>
        )}

        {feedback.length > 0 && (
          <div className="mt-4 rounded-xl border border-slate-200 p-3.5">
            <div className="flex items-center gap-2">
              <MessageSquareText className="h-4 w-4 text-primary" aria-hidden="true" />
              <h3 className="text-xs font-extrabold text-slate-900">
                Öğretmen Geri Bildirimleri
              </h3>
            </div>
            <ul className="mt-2.5 divide-y divide-slate-100">
              {feedback.map((item) => (
                <li key={item.id} className="py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-slate-800">
                      {item.teacher_name || "Öğretmen"}
                    </p>
                    <p className="text-[11px] text-surface-muted">
                      {formatDate(item.created_at, locale)}
                    </p>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700">
                    {item.message}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
