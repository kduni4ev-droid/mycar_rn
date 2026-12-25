import { MaintenanceSetting, MaintenanceStatus, MaintenanceStatusLevel } from '../types';

export interface MaintenanceTemplate {
  title: string;
  intervalKm: number;
  intervalMonths: number | null;
  showOnMainScreen: boolean;
}

export const DEFAULT_MAINTENANCE_TEMPLATES: MaintenanceTemplate[] = [
  { title: 'Моторное масло и фильтр', intervalKm: 10000, intervalMonths: 12, showOnMainScreen: true },
  { title: 'Воздушный фильтр', intervalKm: 15000, intervalMonths: 12, showOnMainScreen: true },
  { title: 'Салонный фильтр', intervalKm: 15000, intervalMonths: 12, showOnMainScreen: true },
  { title: 'Тормозные колодки (передние)', intervalKm: 30000, intervalMonths: null, showOnMainScreen: true },
  { title: 'Свечи зажигания', intervalKm: 40000, intervalMonths: null, showOnMainScreen: false },
  { title: 'Тормозная жидкость', intervalKm: 40000, intervalMonths: 24, showOnMainScreen: false },
  { title: 'Антифриз', intervalKm: 60000, intervalMonths: 36, showOnMainScreen: false },
  { title: 'Ремень / цепь ГРМ', intervalKm: 90000, intervalMonths: 60, showOnMainScreen: false },
];

export const formatNumber = (value: number): string => {
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
};

export const formatMoney = (value: number): string => {
  const rounded = Math.round(value * 100) / 100;
  const [intPart, decPart] = rounded.toFixed(rounded % 1 === 0 ? 0 : 2).split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return decPart ? `${formattedInt},${decPart} ₽` : `${formattedInt} ₽`;
};

export const formatDate = (date: Date | string | number): string => {
  const d = new Date(date);
  if (isNaN(d.getTime())) return '—';
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
};

export const parseNumericInput = (raw: string): number => {
  const normalized = raw.replace(/\s+/g, '').replace(',', '.');
  return parseFloat(normalized);
};

export const isFuelCategoryName = (name?: string | null): boolean => {
  if (!name) return false;
  const lower = name.toLowerCase();
  return lower.includes('топлив') || lower.includes('заправ') || lower.includes('бензин') || lower.includes('дизел');
};

export const getCategoryIcon = (categoryName?: string | null): string => {
  if (!categoryName) return '💰';
  const lower = categoryName.toLowerCase();
  if (isFuelCategoryName(lower)) return '⛽';
  if (lower.includes('обслуж') || lower.includes('то')) return '🔧';
  if (lower.includes('ремонт')) return '🛠️';
  if (lower.includes('шин') || lower.includes('колес')) return '🛞';
  if (lower.includes('мойк')) return '🚿';
  if (lower.includes('страх') || lower.includes('осаго') || lower.includes('каско')) return '🛡️';
  if (lower.includes('парк') || lower.includes('штраф')) return '🅿️';
  return '💰';
};

export const calculateMaintenanceStatus = (
  setting: MaintenanceSetting,
  currentOdometer: number,
  now: Date = new Date()
): MaintenanceStatus => {
  const intervalKm = Math.max(1, setting.intervalKm || 10000);
  const lastKm = setting.lastChangedOdometer || 0;
  const nextOdometer = lastKm + intervalKm;
  const remainingKm = nextOdometer - currentOdometer;
  const kmProgress = Math.max(0, Math.min(1, remainingKm / intervalKm));

  let remainingDays: number | null = null;
  let nextDate: Date | null = null;
  let timeProgress: number | null = null;

  if (setting.intervalMonths && setting.intervalMonths > 0 && setting.lastChangedDate) {
    const lastDate = new Date(setting.lastChangedDate);
    if (!isNaN(lastDate.getTime())) {
      nextDate = new Date(lastDate);
      nextDate.setMonth(nextDate.getMonth() + setting.intervalMonths);

      const totalMs = nextDate.getTime() - lastDate.getTime();
      const remainingMs = nextDate.getTime() - now.getTime();
      remainingDays = Math.ceil(remainingMs / (1000 * 60 * 60 * 24));
      timeProgress = totalMs > 0 ? Math.max(0, Math.min(1, remainingMs / totalMs)) : 0;
    }
  }

  const overallProgress =
    timeProgress !== null ? Math.min(kmProgress, timeProgress) : kmProgress;

  let level: MaintenanceStatusLevel = 'ok';
  if (remainingKm <= 0 || (remainingDays !== null && remainingDays <= 0)) {
    level = 'overdue';
  } else if (
    kmProgress < 0.15 ||
    remainingKm <= 1000 ||
    (remainingDays !== null && remainingDays <= 30)
  ) {
    level = 'soon';
  }

  let statusText: string;
  if (remainingKm <= 0) {
    statusText = `Просрочено на ${formatNumber(Math.abs(remainingKm))} км`;
  } else if (remainingDays !== null && remainingDays <= 0) {
    statusText = `Просрочено по сроку (${Math.abs(remainingDays)} дн.)`;
  } else {
    statusText = `Осталось ${formatNumber(remainingKm)} км`;
  }

  let subText = `на ${formatNumber(nextOdometer)} км`;
  if (remainingDays !== null && nextDate) {
    if (remainingDays <= 0) {
      subText = `срок истёк ${formatDate(nextDate)}`;
    } else if (remainingDays <= 45) {
      subText = `или через ${remainingDays} дн.`;
    } else {
      const monthsLeft = Math.round(remainingDays / 30);
      subText = `или ~${monthsLeft} мес. (${formatDate(nextDate)})`;
    }
  }

  return {
    level,
    remainingKm,
    nextOdometer,
    kmProgress,
    remainingDays,
    nextDate,
    timeProgress,
    overallProgress,
    statusText,
    subText,
  };
};

export const STATUS_COLORS: Record<MaintenanceStatusLevel, string> = {
  overdue: '#EF4444',
  soon: '#F59E0B',
  ok: '#10B981',
};

export const STATUS_BG_COLORS: Record<MaintenanceStatusLevel, string> = {
  overdue: '#FEF2F2',
  soon: '#FFFBEB',
  ok: '#ECFDF5',
};

export const STATUS_LABELS: Record<MaintenanceStatusLevel, string> = {
  overdue: 'Пора менять',
  soon: 'Скоро замена',
  ok: 'В норме',
};
