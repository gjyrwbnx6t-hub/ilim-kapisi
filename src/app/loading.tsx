export default function Loading() {
  return (
    <div
      aria-busy="true"
      aria-label="Sayfa yükleniyor"
      className="flex flex-1 flex-col bg-surface"
    >
      {/* Üst ince İznik mavisi ilerleme şeridi */}
      <div className="h-1 w-full overflow-hidden bg-cream">
        <div className="h-full w-1/3 animate-pulse rounded-full bg-gradient-to-r from-primary via-skyline to-gold" />
      </div>

      {/* Yumuşak fildişi-krem iskelet kartları */}
      <div className="mx-auto w-full max-w-4xl flex-1 space-y-5 px-[5%] py-10">
        <div className="flex items-center justify-between gap-4">
          <div className="h-8 w-48 animate-pulse rounded-xl bg-cream" />
          <div className="h-8 w-24 animate-pulse rounded-full bg-cream" />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="h-32 animate-pulse rounded-2xl border border-cream-border bg-cream-light" />
          <div className="h-32 animate-pulse rounded-2xl border border-cream-border bg-cream-light" />
        </div>

        <div className="h-44 animate-pulse rounded-2xl border border-cream-border bg-cream-light" />
      </div>
    </div>
  );
}
