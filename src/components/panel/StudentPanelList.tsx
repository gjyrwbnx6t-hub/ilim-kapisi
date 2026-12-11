"use client";

import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import StudentPanelCard, {
  type StudentPanelCardProps,
} from "@/components/panel/StudentPanelCard";

interface StudentPanelListProps {
  students: StudentPanelCardProps["student"][];
}

export default function StudentPanelList({ students }: StudentPanelListProps) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const cleaned = query.trim().toLocaleLowerCase("tr-TR");
    if (!cleaned) return students;
    return students.filter((student) =>
      student.name.toLocaleLowerCase("tr-TR").includes(cleaned),
    );
  }, [query, students]);

  return (
    <div className="space-y-3">
      {/* Öğrenci Arama Kutusu */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search
            className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-surface-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Öğrenci adı ile ara..."
            aria-label="Öğrenci adı ile ara"
            className="w-full rounded-xl border border-cream-border bg-white py-2.5 pe-9 ps-9 text-sm text-ink shadow-sm outline-none transition-colors focus:border-primary"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Aramayı temizle"
              className="absolute end-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-surface-muted hover:text-ink"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
        <span className="text-xs font-semibold text-surface-muted">
          {filtered.length} / {students.length} öğrenci
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-surface-muted">
          “{query}” ile eşleşen öğrenci bulunamadı.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((student) => (
            <StudentPanelCard key={student.id} student={student} />
          ))}
        </div>
      )}
    </div>
  );
}
