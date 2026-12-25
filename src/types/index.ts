// Data models for Auto Tracker app

export type FuelType = 'Бензин' | 'Дизель' | 'Газ' | 'Гибрид' | 'Электро';

export interface Vehicle {
  id?: number;
  name: string;
  brand?: string | null;
  model?: string | null;
  year?: number | null;
  plate?: string | null;
  vin?: string | null;
  currentMileage: number;
  fuelType?: FuelType | string | null;
  isDefault: boolean;
}

export interface ExpenseCategory {
  id?: number;
  name: string;
  isSystem: boolean;
}

export interface Expense {
  id?: number;
  date: Date;
  amount: number;
  odometer: number;
  categoryId?: number;
  vehicleId?: number;
  liters?: number | null;
  comment?: string | null;
  category?: ExpenseCategory;
  vehicle?: Vehicle;
}

export interface MaintenanceSetting {
  id?: number;
  vehicleId?: number | null;
  title: string;
  intervalKm: number;
  intervalMonths?: number | null;
  lastChangedOdometer: number;
  lastChangedDate: Date;
  showOnMainScreen: boolean;
  isSystem: boolean;
  notes?: string | null;
  vehicle?: Vehicle;
}

export type MaintenanceStatusLevel = 'overdue' | 'soon' | 'ok';

export interface MaintenanceStatus {
  level: MaintenanceStatusLevel;
  remainingKm: number;
  nextOdometer: number;
  kmProgress: number; // 0 (due/overdue) to 1 (fresh)
  remainingDays: number | null;
  nextDate: Date | null;
  timeProgress: number | null; // 0 to 1
  overallProgress: number; // min of kmProgress and timeProgress
  statusText: string;
  subText: string;
}

export interface AnalyticsSummary {
  totalAmount: number;
  byCategory: Array<{ category: string; amount: number; percentage: number }>;
  expenseCount: number;
  totalLiters: number;
  distanceKm: number;
  costPerKm: number | null;
  avgFuelPer100Km: number | null;
}
