import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Vehicle,
  ExpenseCategory,
  Expense,
  MaintenanceSetting,
  AnalyticsSummary,
} from '../types';
import { DEFAULT_MAINTENANCE_TEMPLATES, isFuelCategoryName } from '../utils/maintenance';

export interface CompleteMaintenanceOptions {
  odometer: number;
  date: Date;
  addExpense?: boolean;
  amount?: number;
  comment?: string | null;
}

export interface IStorageService {
  // Vehicles
  getAllVehicles(): Promise<Vehicle[]>;
  addVehicle(vehicle: Omit<Vehicle, 'id'>, seedDefaultMaintenance?: boolean): Promise<Vehicle>;
  updateVehicle(id: number, vehicle: Partial<Vehicle>): Promise<boolean>;
  updateVehicleMileage(id: number, mileage: number): Promise<boolean>;
  deleteVehicle(id: number): Promise<boolean>;
  getDefaultVehicle(): Promise<Vehicle | null>;
  setDefaultVehicle(id: number): Promise<void>;

  // Expense Categories
  getAllCategories(): Promise<ExpenseCategory[]>;
  addCategory(category: Omit<ExpenseCategory, 'id'>): Promise<ExpenseCategory>;
  updateCategory(id: number, category: Partial<ExpenseCategory>): Promise<boolean>;
  deleteCategory(id: number): Promise<boolean>;

  // Expenses
  saveExpense(expense: Expense): Promise<Expense>;
  deleteExpense(id: number): Promise<void>;
  getAllExpenses(vehicleId?: number): Promise<Expense[]>;
  getExpensesForPeriod(start: Date, end: Date, vehicleId?: number): Promise<Expense[]>;
  getLastOdometer(vehicleId?: number): Promise<number>;
  getAnalyticsForPeriod(start: Date, end: Date, vehicleId?: number): Promise<Map<string, number>>;
  getAnalyticsSummary(start: Date | null, end: Date | null, vehicleId?: number): Promise<AnalyticsSummary>;

  // Maintenance Rules / TO Regulations
  getMaintenanceRules(vehicleId?: number): Promise<MaintenanceSetting[]>;
  addMaintenanceRule(rule: Omit<MaintenanceSetting, 'id'>, vehicleId?: number): Promise<MaintenanceSetting>;
  updateMaintenanceRule(id: number, rule: Partial<MaintenanceSetting>): Promise<boolean>;
  deleteMaintenanceRule(id: number): Promise<boolean>;
  completeMaintenanceRule(id: number, options: CompleteMaintenanceOptions): Promise<boolean>;
  seedDefaultMaintenanceForVehicle(vehicleId: number, currentMileage: number): Promise<void>;
}

const KEYS = {
  NEXT_ID: '@mycar_nextId',
  VEHICLES: '@mycar_vehicles',
  CATEGORIES: '@mycar_categories',
  EXPENSES: '@mycar_expenses',
  MAINTENANCE: '@mycar_maintenance_rules',
};

const getItem = async <T>(key: string): Promise<T[]> => {
  try {
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined') return [];
      const item = localStorage.getItem(key);
      return item ? JSON.parse(item) : [];
    } else {
      const item = await AsyncStorage.getItem(key);
      return item ? JSON.parse(item) : [];
    }
  } catch (error) {
    console.error(`Failed to get item ${key}:`, error);
    return [];
  }
};

const setItem = async <T>(key: string, value: T[]): Promise<void> => {
  try {
    const jsonValue = JSON.stringify(value);
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined') {
        localStorage.setItem(key, jsonValue);
      }
    } else {
      await AsyncStorage.setItem(key, jsonValue);
    }
  } catch (error) {
    console.error(`Failed to set item ${key}:`, error);
  }
};

const normalizeVehicle = (raw: any): Vehicle => ({
  id: raw.id,
  name: raw.name || 'Автомобиль',
  brand: raw.brand ?? null,
  model: raw.model ?? null,
  year: raw.year ?? null,
  plate: raw.plate ?? raw.licensePlate ?? null,
  vin: raw.vin ?? null,
  currentMileage: Number(raw.currentMileage ?? raw.initialMileage ?? 0) || 0,
  fuelType: raw.fuelType ?? 'Бензин',
  isDefault: Boolean(raw.isDefault),
});

const normalizeMaintenanceRule = (raw: any, vehicles: Vehicle[]): MaintenanceSetting => {
  const timestamp = raw.lastChangedDate ?? raw.lastCompletedDate ?? Date.now();
  return {
    id: raw.id,
    vehicleId: raw.vehicleId ?? null,
    title: raw.title || raw.name || 'Регламент ТО',
    intervalKm: Number(raw.intervalKm ?? raw.periodKm ?? 10000) || 10000,
    intervalMonths:
      raw.intervalMonths !== undefined && raw.intervalMonths !== null
        ? Number(raw.intervalMonths)
        : raw.periodMonths !== undefined && raw.periodMonths !== null
        ? Number(raw.periodMonths)
        : null,
    lastChangedOdometer: Number(raw.lastChangedOdometer ?? raw.lastCompletedKm ?? 0) || 0,
    lastChangedDate: new Date(timestamp),
    showOnMainScreen: raw.showOnMainScreen === true || raw.showOnMainScreen === 1,
    isSystem: raw.isSystem === true || raw.isSystem === 1,
    notes: raw.notes ?? null,
    vehicle: raw.vehicleId ? vehicles.find((v) => v.id === raw.vehicleId) : undefined,
  };
};

export class LocalStorageService implements IStorageService {
  private initialized = false;
  private initPromise: Promise<void> | null = null;

  private getNextId = async (): Promise<number> => {
    const raw = await getItem<string>(KEYS.NEXT_ID);
    const currentId = parseInt(raw[0] || '1', 10);
    const nextId = (isNaN(currentId) ? 1 : currentId) + 1;
    await setItem(KEYS.NEXT_ID, [nextId.toString()]);
    return isNaN(currentId) ? 1 : currentId;
  };

  private ensureInitialized = async (): Promise<void> => {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const vehicles = await getItem<any>(KEYS.VEHICLES);
      if (vehicles.length === 0) {
        const vehicleId = await this.getNextId();
        const defaultVehicle: Vehicle = {
          id: vehicleId,
          name: 'Мой автомобиль',
          brand: null,
          model: null,
          year: null,
          plate: null,
          vin: null,
          currentMileage: 0,
          fuelType: 'Бензин',
          isDefault: true,
        };
        await setItem(KEYS.VEHICLES, [defaultVehicle]);

        const existingRules = await getItem<any>(KEYS.MAINTENANCE);
        if (existingRules.length === 0) {
          await this.seedDefaultMaintenanceForVehicle(vehicleId, 0);
        }
      }

      const categories = await getItem<any>(KEYS.CATEGORIES);
      if (categories.length === 0) {
        const defaultNames = [
          'Топливо',
          'Обслуживание',
          'Ремонт',
          'Шины',
          'Мойка',
          'Страховка',
          'Прочее',
        ];
        const created: ExpenseCategory[] = [];
        for (const name of defaultNames) {
          created.push({
            id: await this.getNextId(),
            name,
            isSystem: true,
          });
        }
        await setItem(KEYS.CATEGORIES, created);
      }

      this.initialized = true;
    })();

    return this.initPromise;
  };

  async seedDefaultMaintenanceForVehicle(vehicleId: number, currentMileage: number): Promise<void> {
    const rules = await getItem<any>(KEYS.MAINTENANCE);
    const now = Date.now();
    for (const tpl of DEFAULT_MAINTENANCE_TEMPLATES) {
      rules.push({
        id: await this.getNextId(),
        vehicleId,
        title: tpl.title,
        intervalKm: tpl.intervalKm,
        intervalMonths: tpl.intervalMonths,
        lastChangedOdometer: currentMileage,
        lastChangedDate: now,
        showOnMainScreen: tpl.showOnMainScreen,
        isSystem: false,
        notes: null,
      });
    }
    await setItem(KEYS.MAINTENANCE, rules);
  }

  // Vehicles
  async getAllVehicles(): Promise<Vehicle[]> {
    await this.ensureInitialized();
    const raw = await getItem<any>(KEYS.VEHICLES);
    return raw.map(normalizeVehicle);
  }

  async addVehicle(
    vehicle: Omit<Vehicle, 'id'>,
    seedDefaultMaintenance = true
  ): Promise<Vehicle> {
    await this.ensureInitialized();
    const vehicles = (await getItem<any>(KEYS.VEHICLES)).map(normalizeVehicle);
    const id = await this.getNextId();
    const isDefault = vehicles.length === 0 ? true : Boolean(vehicle.isDefault);

    if (isDefault) {
      vehicles.forEach((v) => {
        v.isDefault = false;
      });
    }

    const newVehicle: Vehicle = {
      ...vehicle,
      id,
      currentMileage: Number(vehicle.currentMileage) || 0,
      isDefault,
    };

    vehicles.push(newVehicle);
    await setItem(KEYS.VEHICLES, vehicles);

    if (seedDefaultMaintenance) {
      await this.seedDefaultMaintenanceForVehicle(id, newVehicle.currentMileage);
    }

    return newVehicle;
  }

  async updateVehicle(id: number, vehicle: Partial<Vehicle>): Promise<boolean> {
    await this.ensureInitialized();
    const vehicles = (await getItem<any>(KEYS.VEHICLES)).map(normalizeVehicle);
    const index = vehicles.findIndex((v) => v.id === id);
    if (index === -1) return false;

    if (vehicle.isDefault) {
      vehicles.forEach((v) => {
        v.isDefault = false;
      });
    }

    vehicles[index] = {
      ...vehicles[index],
      ...vehicle,
      id,
      currentMileage:
        vehicle.currentMileage !== undefined
          ? Number(vehicle.currentMileage) || 0
          : vehicles[index].currentMileage,
    };

    await setItem(KEYS.VEHICLES, vehicles);
    return true;
  }

  async updateVehicleMileage(id: number, mileage: number): Promise<boolean> {
    if (isNaN(mileage) || mileage < 0) return false;
    return this.updateVehicle(id, { currentMileage: Math.round(mileage) });
  }

  async deleteVehicle(id: number): Promise<boolean> {
    await this.ensureInitialized();
    const vehicles = (await getItem<any>(KEYS.VEHICLES)).map(normalizeVehicle);
    if (vehicles.length <= 1) {
      return false;
    }

    const target = vehicles.find((v) => v.id === id);
    if (!target) return false;

    const filteredVehicles = vehicles.filter((v) => v.id !== id);
    if (target.isDefault && filteredVehicles.length > 0) {
      filteredVehicles[0].isDefault = true;
    }
    await setItem(KEYS.VEHICLES, filteredVehicles);

    // Cascade delete vehicle expenses and maintenance rules
    const expenses = await getItem<any>(KEYS.EXPENSES);
    await setItem(
      KEYS.EXPENSES,
      expenses.filter((e: any) => e.vehicleId !== id)
    );

    const rules = await getItem<any>(KEYS.MAINTENANCE);
    await setItem(
      KEYS.MAINTENANCE,
      rules.filter((r: any) => r.vehicleId !== id)
    );

    return true;
  }

  async getDefaultVehicle(): Promise<Vehicle | null> {
    await this.ensureInitialized();
    const vehicles = (await getItem<any>(KEYS.VEHICLES)).map(normalizeVehicle);
    return vehicles.find((v) => v.isDefault) || vehicles[0] || null;
  }

  async setDefaultVehicle(id: number): Promise<void> {
    await this.ensureInitialized();
    const vehicles = (await getItem<any>(KEYS.VEHICLES)).map(normalizeVehicle);
    vehicles.forEach((v) => {
      v.isDefault = v.id === id;
    });
    await setItem(KEYS.VEHICLES, vehicles);
  }

  // Expense Categories
  async getAllCategories(): Promise<ExpenseCategory[]> {
    await this.ensureInitialized();
    const raw = await getItem<any>(KEYS.CATEGORIES);
    return raw
      .filter((c: any) => c && typeof c.name === 'string')
      .map((c: any) => ({
        id: c.id,
        name: c.name,
        isSystem: Boolean(c.isSystem),
      }));
  }

  async addCategory(category: Omit<ExpenseCategory, 'id'>): Promise<ExpenseCategory> {
    await this.ensureInitialized();
    const categories = await this.getAllCategories();
    const newCategory: ExpenseCategory = {
      id: await this.getNextId(),
      name: category.name.trim(),
      isSystem: Boolean(category.isSystem),
    };
    categories.push(newCategory);
    await setItem(KEYS.CATEGORIES, categories);
    return newCategory;
  }

  async updateCategory(id: number, category: Partial<ExpenseCategory>): Promise<boolean> {
    await this.ensureInitialized();
    const categories = await this.getAllCategories();
    const index = categories.findIndex((c) => c.id === id);
    if (index === -1) return false;
    categories[index] = {
      ...categories[index],
      ...category,
      name: category.name ? category.name.trim() : categories[index].name,
      id,
    };
    await setItem(KEYS.CATEGORIES, categories);
    return true;
  }

  async deleteCategory(id: number): Promise<boolean> {
    await this.ensureInitialized();
    const categories = await this.getAllCategories();
    const target = categories.find((c) => c.id === id);
    if (!target || target.isSystem) return false;
    await setItem(
      KEYS.CATEGORIES,
      categories.filter((c) => c.id !== id)
    );
    return true;
  }

  // Expenses
  private bumpVehicleMileageIfHigher = async (
    vehicleId: number | undefined | null,
    odometer: number
  ): Promise<void> => {
    if (!vehicleId || !odometer || odometer <= 0) return;
    const vehicles = (await getItem<any>(KEYS.VEHICLES)).map(normalizeVehicle);
    const idx = vehicles.findIndex((v) => v.id === vehicleId);
    if (idx !== -1 && odometer > vehicles[idx].currentMileage) {
      vehicles[idx].currentMileage = Math.round(odometer);
      await setItem(KEYS.VEHICLES, vehicles);
    }
  };

  async saveExpense(expense: Expense): Promise<Expense> {
    await this.ensureInitialized();
    const expenses = await getItem<any>(KEYS.EXPENSES);
    const timestamp =
      expense.date instanceof Date ? expense.date.getTime() : new Date(expense.date).getTime();

    if (expense.id) {
      const index = expenses.findIndex((e: any) => e.id === expense.id);
      if (index !== -1) {
        expenses[index] = {
          ...expenses[index],
          date: timestamp,
          amount: expense.amount,
          odometer: expense.odometer,
          categoryId: expense.categoryId,
          vehicleId: expense.vehicleId,
          liters: expense.liters ?? null,
          comment: expense.comment ?? null,
        };
        await setItem(KEYS.EXPENSES, expenses);
      }
      await this.bumpVehicleMileageIfHigher(expense.vehicleId, expense.odometer);
      return expense;
    } else {
      const id = await this.getNextId();
      const record = {
        id,
        date: timestamp,
        amount: expense.amount,
        odometer: expense.odometer,
        categoryId: expense.categoryId,
        vehicleId: expense.vehicleId,
        liters: expense.liters ?? null,
        comment: expense.comment ?? null,
      };
      expenses.push(record);
      await setItem(KEYS.EXPENSES, expenses);
      await this.bumpVehicleMileageIfHigher(expense.vehicleId, expense.odometer);
      return { ...expense, id };
    }
  }

  async deleteExpense(id: number): Promise<void> {
    await this.ensureInitialized();
    const expenses = await getItem<any>(KEYS.EXPENSES);
    await setItem(
      KEYS.EXPENSES,
      expenses.filter((e: any) => e.id !== id)
    );
  }

  async getAllExpenses(vehicleId?: number): Promise<Expense[]> {
    await this.ensureInitialized();
    const expenses = await getItem<any>(KEYS.EXPENSES);
    const vehicles = await this.getAllVehicles();
    const categories = await this.getAllCategories();

    const filtered = vehicleId
      ? expenses.filter((e: any) => e.vehicleId === vehicleId)
      : expenses;

    return filtered
      .map((e: any) => ({
        id: e.id,
        date: new Date(e.date),
        amount: Number(e.amount) || 0,
        odometer: Number(e.odometer) || 0,
        categoryId: e.categoryId,
        vehicleId: e.vehicleId,
        liters: e.liters !== undefined && e.liters !== null ? Number(e.liters) : null,
        comment: e.comment ?? null,
        category: e.categoryId ? categories.find((c) => c.id === e.categoryId) : undefined,
        vehicle: e.vehicleId ? vehicles.find((v) => v.id === e.vehicleId) : undefined,
      }))
      .sort((a, b) => b.date.getTime() - a.date.getTime());
  }

  async getExpensesForPeriod(
    start: Date,
    end: Date,
    vehicleId?: number
  ): Promise<Expense[]> {
    const all = await this.getAllExpenses(vehicleId);
    const startMs = new Date(start).setHours(0, 0, 0, 0);
    const endMs = new Date(end).setHours(23, 59, 59, 999);
    return all.filter((e) => {
      const t = e.date.getTime();
      return t >= startMs && t <= endMs;
    });
  }

  async getLastOdometer(vehicleId?: number): Promise<number> {
    await this.ensureInitialized();
    const vehicles = await this.getAllVehicles();
    const expenses = await getItem<any>(KEYS.EXPENSES);
    const rules = await getItem<any>(KEYS.MAINTENANCE);

    let maxOdo = 0;

    if (vehicleId) {
      const v = vehicles.find((item) => item.id === vehicleId);
      if (v && v.currentMileage > maxOdo) maxOdo = v.currentMileage;

      for (const e of expenses) {
        if (e.vehicleId === vehicleId && (Number(e.odometer) || 0) > maxOdo) {
          maxOdo = Number(e.odometer);
        }
      }
      for (const r of rules) {
        const lastKm = Number(r.lastChangedOdometer ?? r.lastCompletedKm ?? 0);
        if (r.vehicleId === vehicleId && lastKm > maxOdo) {
          maxOdo = lastKm;
        }
      }
      return maxOdo;
    }

    for (const v of vehicles) {
      if (v.currentMileage > maxOdo) maxOdo = v.currentMileage;
    }
    for (const e of expenses) {
      if ((Number(e.odometer) || 0) > maxOdo) maxOdo = Number(e.odometer);
    }
    return maxOdo;
  }

  async getAnalyticsForPeriod(
    start: Date,
    end: Date,
    vehicleId?: number
  ): Promise<Map<string, number>> {
    const expenses = await this.getExpensesForPeriod(start, end, vehicleId);
    const result = new Map<string, number>();
    expenses.forEach((e) => {
      const name = e.category?.name || 'Без категории';
      result.set(name, (result.get(name) || 0) + e.amount);
    });
    return result;
  }

  async getAnalyticsSummary(
    start: Date | null,
    end: Date | null,
    vehicleId?: number
  ): Promise<AnalyticsSummary> {
    const expenses =
      start && end
        ? await this.getExpensesForPeriod(start, end, vehicleId)
        : await this.getAllExpenses(vehicleId);

    const totalAmount = expenses.reduce((sum, e) => sum + e.amount, 0);
    const byCategoryMap = new Map<string, number>();
    let totalLiters = 0;

    for (const e of expenses) {
      const name = e.category?.name || 'Без категории';
      byCategoryMap.set(name, (byCategoryMap.get(name) || 0) + e.amount);
      if (e.liters && e.liters > 0) {
        totalLiters += e.liters;
      }
    }

    const byCategory = Array.from(byCategoryMap.entries())
      .map(([category, amount]) => ({
        category,
        amount,
        percentage: totalAmount > 0 ? amount / totalAmount : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    // Distance & fuel consumption (accurate when scoped to single vehicle, or summed per vehicle)
    const groupedByVehicle = new Map<number, Expense[]>();
    for (const e of expenses) {
      const vid = e.vehicleId ?? -1;
      const list = groupedByVehicle.get(vid) || [];
      list.push(e);
      groupedByVehicle.set(vid, list);
    }

    let distanceKm = 0;
    let fuelDistanceKm = 0;
    let fuelLitersForAvg = 0;

    groupedByVehicle.forEach((list) => {
      const validOdos = list.map((e) => e.odometer).filter((o) => o > 0);
      if (validOdos.length >= 2) {
        distanceKm += Math.max(...validOdos) - Math.min(...validOdos);
      }

      const fuelLogs = list
        .filter((e) => (e.liters && e.liters > 0) || isFuelCategoryName(e.category?.name))
        .filter((e) => e.odometer > 0 && e.liters && e.liters > 0)
        .sort((a, b) => a.odometer - b.odometer);

      if (fuelLogs.length >= 2) {
        const dist = fuelLogs[fuelLogs.length - 1].odometer - fuelLogs[0].odometer;
        if (dist > 0) {
          // Exclude first fill-up liters since distance is measured after it
          const litersAfterFirst = fuelLogs
            .slice(1)
            .reduce((sum, e) => sum + (e.liters || 0), 0);
          fuelDistanceKm += dist;
          fuelLitersForAvg += litersAfterFirst;
        }
      }
    });

    const costPerKm = distanceKm > 0 ? totalAmount / distanceKm : null;
    const avgFuelPer100Km =
      fuelDistanceKm > 0 && fuelLitersForAvg > 0
        ? (fuelLitersForAvg / fuelDistanceKm) * 100
        : null;

    return {
      totalAmount,
      byCategory,
      expenseCount: expenses.length,
      totalLiters,
      distanceKm,
      costPerKm,
      avgFuelPer100Km,
    };
  }

  // Maintenance Rules / TO Regulations
  async getMaintenanceRules(vehicleId?: number): Promise<MaintenanceSetting[]> {
    await this.ensureInitialized();
    const rules = await getItem<any>(KEYS.MAINTENANCE);
    const vehicles = await this.getAllVehicles();

    let filtered = rules;
    if (vehicleId) {
      filtered = rules.filter((s: any) => s.vehicleId === vehicleId || s.vehicleId === null);
    }

    return filtered
      .map((s: any) => normalizeMaintenanceRule(s, vehicles))
      .sort((a, b) => a.title.localeCompare(b.title));
  }

  async addMaintenanceRule(
    rule: Omit<MaintenanceSetting, 'id'>,
    vehicleId?: number
  ): Promise<MaintenanceSetting> {
    await this.ensureInitialized();
    const rules = await getItem<any>(KEYS.MAINTENANCE);
    const targetVehicleId = vehicleId ?? rule.vehicleId ?? null;
    const timestamp =
      rule.lastChangedDate instanceof Date
        ? rule.lastChangedDate.getTime()
        : new Date(rule.lastChangedDate || Date.now()).getTime();

    const record = {
      id: await this.getNextId(),
      vehicleId: targetVehicleId,
      title: rule.title.trim(),
      intervalKm: Math.max(100, Math.round(Number(rule.intervalKm) || 10000)),
      intervalMonths:
        rule.intervalMonths && rule.intervalMonths > 0
          ? Math.round(Number(rule.intervalMonths))
          : null,
      lastChangedOdometer: Math.max(0, Math.round(Number(rule.lastChangedOdometer) || 0)),
      lastChangedDate: timestamp,
      showOnMainScreen: Boolean(rule.showOnMainScreen),
      isSystem: Boolean(rule.isSystem),
      notes: rule.notes ?? null,
    };

    rules.push(record);
    await setItem(KEYS.MAINTENANCE, rules);
    await this.bumpVehicleMileageIfHigher(targetVehicleId, record.lastChangedOdometer);

    const vehicles = await this.getAllVehicles();
    return normalizeMaintenanceRule(record, vehicles);
  }

  async updateMaintenanceRule(
    id: number,
    rule: Partial<MaintenanceSetting>
  ): Promise<boolean> {
    await this.ensureInitialized();
    const rules = await getItem<any>(KEYS.MAINTENANCE);
    const index = rules.findIndex((r: any) => r.id === id);
    if (index === -1) return false;

    const current = rules[index];
    const updated: any = {
      ...current,
      ...rule,
      id,
    };

    if (rule.title !== undefined) {
      updated.title = rule.title.trim();
    }
    if (rule.lastChangedDate !== undefined) {
      updated.lastChangedDate =
        rule.lastChangedDate instanceof Date
          ? rule.lastChangedDate.getTime()
          : new Date(rule.lastChangedDate).getTime();
    }
    if (rule.intervalKm !== undefined) {
      updated.intervalKm = Math.max(100, Math.round(Number(rule.intervalKm) || 10000));
    }
    if (rule.lastChangedOdometer !== undefined) {
      updated.lastChangedOdometer = Math.max(
        0,
        Math.round(Number(rule.lastChangedOdometer) || 0)
      );
    }

    rules[index] = updated;
    await setItem(KEYS.MAINTENANCE, rules);

    const targetVehicleId = updated.vehicleId ?? null;
    await this.bumpVehicleMileageIfHigher(targetVehicleId, updated.lastChangedOdometer);

    return true;
  }

  async deleteMaintenanceRule(id: number): Promise<boolean> {
    await this.ensureInitialized();
    const rules = await getItem<any>(KEYS.MAINTENANCE);
    await setItem(
      KEYS.MAINTENANCE,
      rules.filter((r: any) => r.id !== id)
    );
    return true;
  }

  async completeMaintenanceRule(
    id: number,
    options: CompleteMaintenanceOptions
  ): Promise<boolean> {
    await this.ensureInitialized();
    const rules = await getItem<any>(KEYS.MAINTENANCE);
    const target = rules.find((r: any) => r.id === id);
    if (!target) return false;

    const updated = await this.updateMaintenanceRule(id, {
      lastChangedOdometer: options.odometer,
      lastChangedDate: options.date,
    });

    if (updated && options.addExpense && options.amount && options.amount > 0) {
      const categories = await this.getAllCategories();
      const serviceCategory =
        categories.find((c) => c.name.toLowerCase().includes('обслуж')) ||
        categories.find((c) => c.name.toLowerCase() === 'то') ||
        categories[0];

      const commentText = options.comment?.trim()
        ? `${target.title}: ${options.comment.trim()}`
        : `ТО: ${target.title}`;

      await this.saveExpense({
        date: options.date,
        amount: options.amount,
        odometer: options.odometer,
        categoryId: serviceCategory?.id,
        vehicleId: target.vehicleId ?? undefined,
        liters: null,
        comment: commentText,
      });
    }

    return updated;
  }
}

export const localDb = new LocalStorageService();
