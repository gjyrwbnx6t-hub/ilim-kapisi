"use client";

import { useState } from "react";
import { ArrowLeft, Minus, Plus } from "lucide-react";
import { useSitePreferences } from "@/components/settings/SitePreferencesProvider";
import {
  REARAPCA_LAST_NOTIFICATION_STORAGE_KEY,
  type RearapcaSettings,
} from "@/lib/rearapca-settings";

interface RearapcaSettingsScreenProps {
  settings: RearapcaSettings;
  dailyGoal: number;
  onChange: (next: RearapcaSettings) => void;
  onDailyGoalChange: (next: number) => void;
  onBack: () => void;
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
      {children}
    </p>
  );
}

function SettingsCard({ children }: { children: React.ReactNode }) {
  return <div className="overflow-hidden rounded-2xl bg-white shadow-sm">{children}</div>;
}

function ChoiceRow({
  label,
  value,
  onClick,
}: {
  label: string;
  value: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className="block w-full border-b border-slate-100 px-5 py-4 text-left last:border-b-0 disabled:cursor-default"
    >
      <span className="block text-[15px] font-semibold text-slate-900">{label}</span>
      <span className="mt-0.5 block text-[15px] font-semibold text-sky-500">
        {value}
      </span>
    </button>
  );
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-4 last:border-b-0">
      <span className="text-[15px] font-semibold text-slate-900">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full p-0.5 transition-colors ${
          checked ? "bg-sky-500" : "bg-slate-200"
        }`}
      >
        <span
          className={`block size-6 rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}

const QUIET_HOUR_PRESETS = [
  { start: 22, end: 8, label: "22:00 – 08:00" },
  { start: 23, end: 7, label: "23:00 – 07:00" },
  { start: 0, end: 0, label: "Kapalı" },
] as const;

const NOTIFICATION_FREQUENCIES = [1, 2, 4, 8] as const;

export default function RearapcaSettingsScreen({
  settings,
  dailyGoal,
  onChange,
  onDailyGoalChange,
  onBack,
}: RearapcaSettingsScreenProps) {
  const { language, theme, toggleLanguage, toggleTheme } = useSitePreferences();
  const [notificationMessage, setNotificationMessage] = useState<string | null>(
    null,
  );

  const patch = <Key extends keyof RearapcaSettings>(
    key: Key,
    value: RearapcaSettings[Key],
  ) => onChange({ ...settings, [key]: value });

  const toggleNotifications = async (enabled: boolean) => {
    setNotificationMessage(null);
    if (!enabled) {
      patch("notificationsEnabled", false);
      return;
    }

    if (!("Notification" in window)) {
      setNotificationMessage("Bu tarayıcı bildirimleri desteklemiyor.");
      return;
    }

    const permission =
      Notification.permission === "granted"
        ? "granted"
        : await Notification.requestPermission();

    if (permission !== "granted") {
      setNotificationMessage("Bildirim izni verilmedi.");
      return;
    }

    window.localStorage.setItem(
      REARAPCA_LAST_NOTIFICATION_STORAGE_KEY,
      String(Date.now()),
    );
    patch("notificationsEnabled", true);
  };

  const currentQuietIndex = Math.max(
    0,
    QUIET_HOUR_PRESETS.findIndex(
      (item) =>
        item.start === settings.quietHoursStart &&
        item.end === settings.quietHoursEnd,
    ),
  );
  const quietLabel = QUIET_HOUR_PRESETS[currentQuietIndex].label;

  return (
    <div className="space-y-6 pb-8">
      <div className="relative flex items-center justify-center">
        <button
          type="button"
          onClick={onBack}
          className="absolute left-0 flex h-10 w-10 items-center justify-center rounded-full text-slate-700 hover:bg-white/70"
          aria-label="Geri"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h2 className="text-lg font-bold text-slate-900">Ayarlar</h2>
      </div>

      <section>
        <SectionLabel>Görünüm</SectionLabel>
        <SettingsCard>
          <ChoiceRow
            label="Tema"
            value={theme === "dark" ? "Koyu" : "Açık"}
            onClick={toggleTheme}
          />
          <ChoiceRow
            label="Arayüz dili"
            value={language === "ar" ? "العربية" : "Türkçe"}
            onClick={toggleLanguage}
          />
        </SettingsCard>
      </section>

      <section>
        <SectionLabel>Genel</SectionLabel>
        <SettingsCard>
          <ChoiceRow label="Ana dil" value="Türkçe" />
          <ChoiceRow label="Öğrenilen dil" value="Fasih Arapça" />
          <ToggleRow
            label="Yazma alıştırmasını göster"
            checked={settings.enableTypingExercise}
            onChange={(value) => patch("enableTypingExercise", value)}
          />
          <ToggleRow
            label="Çoktan seçmeli alıştırmayı göster"
            checked={settings.enableMultipleChoiceExercise}
            onChange={(value) => patch("enableMultipleChoiceExercise", value)}
          />
          <ChoiceRow
            label="Yeni kelimelerde ilk görünen yüz"
            value={settings.newWordsFirst === "arabic" ? "Arapça" : "Türkçe"}
            onClick={() =>
              patch(
                "newWordsFirst",
                settings.newWordsFirst === "arabic" ? "turkish" : "arabic",
              )
            }
          />
          <ChoiceRow
            label="Yeni kelime öğrenme modu"
            value={
              settings.newWordRecallTarget === "arabic"
                ? "Arapça kelimeyi hatırla"
                : "Türkçe anlamı hatırla"
            }
            onClick={() =>
              patch(
                "newWordRecallTarget",
                settings.newWordRecallTarget === "arabic" ? "turkish" : "arabic",
              )
            }
          />
          <ChoiceRow
            label="Kelime tekrar modu"
            value={
              settings.reviewRecallTarget === "arabic"
                ? "Arapça kelimeyi hatırla"
                : "Türkçe anlamı hatırla"
            }
            onClick={() =>
              patch(
                "reviewRecallTarget",
                settings.reviewRecallTarget === "arabic" ? "turkish" : "arabic",
              )
            }
          />
          <ChoiceRow label="Ezberlenmiş sayılma aralığı" value="60 gün" />
          <ToggleRow
            label="Arapça harekeleri göster"
            checked={settings.showDiacritics}
            onChange={(value) => patch("showDiacritics", value)}
          />

          <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-4">
            <div>
              <p className="text-[15px] font-semibold text-slate-900">
                Günlük hedef
              </p>
              <p className="mt-0.5 text-[15px] font-semibold text-sky-500">
                {dailyGoal} yeni kelime
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onDailyGoalChange(Math.max(1, dailyGoal - 1))}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700"
                aria-label="Günlük hedefi azalt"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onDailyGoalChange(dailyGoal + 1)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-500 text-white"
                aria-label="Günlük hedefi artır"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          <ChoiceRow
            label="Tekrar edilecek kelimeler"
            value={
              settings.reviewScope === "selected"
                ? "Yalnızca seçili derslerden"
                : "Tüm derslerden"
            }
            onClick={() =>
              patch(
                "reviewScope",
                settings.reviewScope === "selected" ? "all" : "selected",
              )
            }
          />
          <ToggleRow
            label="Kaydırma yönünü ters çevir"
            checked={settings.invertSwipe}
            onChange={(value) => patch("invertSwipe", value)}
          />
        </SettingsCard>
      </section>

      <section>
        <SectionLabel>Telaffuz</SectionLabel>
        <SettingsCard>
          <ToggleRow
            label="Arapça kelimeleri otomatik seslendir"
            checked={settings.autoPronounce}
            onChange={(value) => patch("autoPronounce", value)}
          />
          <div className="px-5 py-4">
            <div className="flex items-center justify-between gap-4">
              <span className="text-[15px] font-semibold text-slate-900">
                Konuşma hızı
              </span>
              <span className="font-semibold text-sky-500">
                {settings.speechRate.toFixed(1)}×
              </span>
            </div>
            <input
              type="range"
              min="0.6"
              max="1.5"
              step="0.1"
              value={settings.speechRate}
              onChange={(event) => patch("speechRate", Number(event.target.value))}
              className="mt-3 h-2 w-full cursor-pointer accent-sky-500"
              aria-label="Konuşma hızı"
            />
          </div>
        </SettingsCard>
      </section>

      <section>
        <SectionLabel>Bildirimler</SectionLabel>
        <SettingsCard>
          <ToggleRow
            label="Tekrar bildirimlerini aç"
            checked={settings.notificationsEnabled}
            onChange={(value) => void toggleNotifications(value)}
          />
          <ChoiceRow
            label="Sessiz saatler"
            value={quietLabel}
            onClick={() => {
              const next =
                QUIET_HOUR_PRESETS[
                  (currentQuietIndex + 1) % QUIET_HOUR_PRESETS.length
                ];
              onChange({
                ...settings,
                quietHoursStart: next.start,
                quietHoursEnd: next.end,
              });
            }}
          />
          <ChoiceRow
            label="Bildirim sıklığı sınırı"
            value={`${settings.notificationFrequencyHours} saatte bir`}
            onClick={() => {
              const currentIndex = NOTIFICATION_FREQUENCIES.indexOf(
                settings.notificationFrequencyHours as 1 | 2 | 4 | 8,
              );
              patch(
                "notificationFrequencyHours",
                NOTIFICATION_FREQUENCIES[
                  (currentIndex + 1) % NOTIFICATION_FREQUENCIES.length
                ],
              );
            }}
          />
        </SettingsCard>
        <p className="mt-2 px-1 text-xs leading-relaxed text-slate-500">
          Hatırlatmalar, site tarayıcıda açıkken ve tekrar bekleyen kelimeleriniz
          varken gönderilir.
        </p>
        {notificationMessage && (
          <p className="mt-2 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-600">
            {notificationMessage}
          </p>
        )}
      </section>
    </div>
  );
}
