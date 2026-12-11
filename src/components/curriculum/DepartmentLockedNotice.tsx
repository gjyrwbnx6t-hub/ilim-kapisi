"use client";

import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Lock,
  LogIn,
  Settings,
  UserPlus,
} from "lucide-react";
import { useSitePreferences } from "@/components/settings/SitePreferencesProvider";
import type { DepartmentAccessState } from "@/lib/department-access";

interface DepartmentLockedNoticeProps {
  access: DepartmentAccessState;
  titleTr: string;
  titleAr?: string;
}

export default function DepartmentLockedNotice({
  access,
  titleTr,
  titleAr,
}: DepartmentLockedNoticeProps) {
  const { language, direction } = useSitePreferences();
  const isAr = language === "ar";
  const BackArrow = isAr ? ArrowRight : ArrowLeft;
  const headingTitle = isAr && titleAr ? titleAr : titleTr;

  return (
    <div
      dir={direction}
      className={`flex flex-1 items-center justify-center bg-surface px-4 py-12 ${
        isAr ? "font-arabic" : ""
      }`}
    >
      <section className="lobby-card w-full max-w-lg rounded-3xl border-2 border-[#DFCEAE] bg-cream-light p-6 text-center shadow-sm sm:p-8">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[#C88E26] bg-gradient-to-b from-[#2E6DB0] via-[#1D4E89] to-[#153A66] text-[#F4CC76] shadow-[0_4px_0_#0F2A4A]">
          <Lock className="h-7 w-7" aria-hidden="true" />
        </div>

        <h1 className="mt-4 text-2xl font-black tracking-tight text-ink">
          {headingTitle}
        </h1>

        <p className="mt-1 text-xs font-extrabold uppercase tracking-wider text-primary">
          {isAr
            ? "هذا القسم مقفل — يُفتح بموافقة المعلم"
            : "Bu alan kilitli · Öğretmen onayı ile açılır"}
        </p>

        <p className="mt-3 text-sm leading-relaxed text-surface-muted">
          {!access.isAuthed
            ? isAr
              ? "للوصول إلى هذا القسم، أنشئ حساب طالب ثم اربط حسابك بمعلمك عبر رمز المعلم في الإعدادات. سيفتح المعلم القسم لك من لوحته."
              : "Bu bölüme erişebilmek için önce öğrenci hesabıyla giriş yapın, ardından Ayarlar’dan öğretmen kodunu girerek bir öğretmenin öğrencisi olun. Öğretmeniniz izin verdiğinde erişiminiz açılır."
            : !access.hasLinkedTeacher
              ? isAr
                ? "حسابك جاهز لكنك لم ترتبط بمعلم بعد. أدخل رمز المعلم من صفحة الإعدادات ليتمكن معلمك من فتح هذا القسم لك."
                : "Henüz bir öğretmene bağlı değilsiniz. Ayarlar → Öğretmen İzinleri bölümünden öğretmeninizin kodunu girerek öğrencisi olun; ardından öğretmeniniz bu bölümü açabilir."
              : isAr
                ? "أنت مرتبط بمعلمك حالياً، وبانتظار أن يفعّل لك هذا القسم من لوحة المعلم."
                : "Öğretmen bağlantınız aktif. Öğretmeniniz kendi Öğretmen Paneli üzerinden bu bölüm için izninizi açtığında kilit otomatik olarak kalkacaktır."}
        </p>

        {/* 3 Adımlı İlerleme Özeti */}
        <ol className="mt-5 space-y-2 text-start text-xs">
          <li className="flex items-center gap-2.5 rounded-xl border border-cream-border bg-surface px-3.5 py-2.5">
            <CheckCircle2
              className={`h-4 w-4 shrink-0 ${
                access.isAuthed ? "text-primary" : "text-surface-muted/40"
              }`}
              aria-hidden="true"
            />
            <span
              className={
                access.isAuthed
                  ? "font-bold text-ink"
                  : "font-medium text-surface-muted"
              }
            >
              {isAr ? "١. التسجيل كطالب" : "1. Öğrenci hesabıyla giriş yap"}
            </span>
          </li>

          <li className="flex items-center gap-2.5 rounded-xl border border-cream-border bg-surface px-3.5 py-2.5">
            <CheckCircle2
              className={`h-4 w-4 shrink-0 ${
                access.hasLinkedTeacher
                  ? "text-primary"
                  : "text-surface-muted/40"
              }`}
              aria-hidden="true"
            />
            <span
              className={
                access.hasLinkedTeacher
                  ? "font-bold text-ink"
                  : "font-medium text-surface-muted"
              }
            >
              {isAr
                ? "٢. الارتباط بمعلم عبر رمز المعلم"
                : "2. Öğretmen koduyla bir öğretmene bağlan"}
            </span>
          </li>

          <li className="flex items-center gap-2.5 rounded-xl border border-cream-border bg-surface px-3.5 py-2.5">
            <Lock
              className="h-4 w-4 shrink-0 text-[#C88E26]"
              aria-hidden="true"
            />
            <span className="font-medium text-surface-muted">
              {isAr
                ? "٣. فتح القسم من لوحة المعلم"
                : "3. Öğretmenin panelden bölüm iznini açması"}
            </span>
          </li>
        </ol>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          {!access.isAuthed ? (
            <>
              <Link
                href="/kayit"
                className="inline-flex items-center gap-2 rounded-xl border-2 border-[#C88E26] bg-gradient-to-b from-[#F8DC95] to-[#DDA136] px-5 py-2.5 text-sm font-black text-[#0F2A4A] shadow-[0_3px_0_#9A6B1A] transition-all hover:brightness-105"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                {isAr ? "إنشاء حساب طالب" : "Öğrenci Kaydı Oluştur"}
              </Link>
              <Link
                href="/giris"
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-dark"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                {isAr ? "تسجيل الدخول" : "Giriş Yap"}
              </Link>
            </>
          ) : (
            <Link
              href="/ayarlar"
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-dark"
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
              {!access.hasLinkedTeacher
                ? isAr
                  ? "إدخال رمز المعلم"
                  : "Öğretmen Kodu Gir (Ayarlar)"
                : isAr
                  ? "مراجعة الأذونات في الإعدادات"
                  : "İzin Durumunu Gör (Ayarlar)"}
            </Link>
          )}

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-cream-border bg-surface px-4 py-2.5 text-sm font-bold text-ink transition-colors hover:border-primary/50 hover:text-primary"
          >
            <BackArrow className="h-4 w-4" aria-hidden="true" />
            {isAr ? "العودة للرئيسية" : "Ana Sayfa"}
          </Link>
        </div>
      </section>
    </div>
  );
}
