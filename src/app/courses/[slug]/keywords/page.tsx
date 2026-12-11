import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Breadcrumb from "@/components/layout/Breadcrumb";
import DepartmentLockedNotice from "@/components/curriculum/DepartmentLockedNotice";
import VocabularyTrainer from "@/components/course/VocabularyTrainer";
import { getCourseBySlug } from "@/data/courses";
import { getDepartmentById } from "@/data/departments";
import { getVocabulary } from "@/lib/content";
import {
  canAccessCourseDepartments,
  getRequestDepartmentAccess,
} from "@/lib/department-access";

export const dynamic = "force-dynamic";

interface KeywordsPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: KeywordsPageProps): Promise<Metadata> {
  const { slug } = await params;
  const course = getCourseBySlug(slug);

  if (!course) {
    return { title: "Ders bulunamadı" };
  }

  return { title: `${course.titleAr} — Anahtar Kelimeler` };
}

export default async function KeywordsPage({ params }: KeywordsPageProps) {
  const { slug } = await params;
  const course = getCourseBySlug(slug);

  if (!course) {
    notFound();
  }

  if (course.departments.length > 0) {
    const access = await getRequestDepartmentAccess();
    if (!canAccessCourseDepartments(access, course.departments)) {
      const dept = getDepartmentById(course.departments[0]);
      return (
        <>
          <Breadcrumb
            items={[
              { label: "Ana Sayfa", href: "/" },
              dept
                ? { label: dept.titleTr, href: `/departments/${dept.slug}` }
                : { label: "Dersler" },
              { label: course.titleAr },
            ]}
          />
          <DepartmentLockedNotice
            access={access}
            titleTr={course.titleTr || dept?.titleTr || "Ders Kilitli"}
            titleAr={course.titleAr}
          />
        </>
      );
    }
  }

  const vocabulary = getVocabulary(course.contentSlug);
  const firstDepartment = getDepartmentById(course.departments[0]);

  return (
    <>
      <Breadcrumb
        items={[
          { label: "Ana Sayfa", href: "/" },
          firstDepartment
            ? {
                label: firstDepartment.titleTr,
                href: `/departments/${firstDepartment.slug}`,
              }
            : { label: "Dersler" },
          { label: course.titleAr, href: `/courses/${course.slug}` },
          { label: "Anahtar Kelimeler" },
        ]}
      />

      <div className="flex flex-1 flex-col bg-surface min-h-0">
        {vocabulary ? (
          <VocabularyTrainer set={vocabulary} />
        ) : (
          <div className="m-auto rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-surface-muted shadow-sm">
            <p>Bu ders için kelime kartları henüz eklenmedi.</p>
            <Link
              href={`/courses/${course.slug}`}
              className="mt-4 inline-block text-sm font-medium text-primary hover:underline"
            >
              Derse geri dön
            </Link>
          </div>
        )}
      </div>
    </>
  );
}
