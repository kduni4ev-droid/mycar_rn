// Database service facade - uses LocalStorageService for reliable offline storage on mobile & web
import { localDb, IStorageService, CompleteMaintenanceOptions } from './storage';
import { Vehicle, ExpenseCategory, Expense, MaintenanceSetting } from '../types';

export const db: IStorageService = localDb;

export const initDatabase = async (): Promise<void> => {
  await localDb.getAllVehicles();
};

// Vehicles
export const getAllVehicles = () => localDb.getAllVehicles();
export const addVehicle = (v: Omit<Vehicle, 'id'>, seedDefaultMaintenance = true) =>
  localDb.addVehicle(v, seedDefaultMaintenance);
export const updateVehicle = (id: number, v: Partial<Vehicle>) =>
  localDb.updateVehicle(id, v);
export const updateVehicleMileage = (id: number, mileage: number) =>
  localDb.updateVehicleMileage(id, mileage);
export const deleteVehicle = (id: number) => localDb.deleteVehicle(id);
export const getDefaultVehicle = () => localDb.getDefaultVehicle();
export const setDefaultVehicle = (id: number) => localDb.setDefaultVehicle(id);

// Expense Categories
export const getAllCategories = () => localDb.getAllCategories();
export const addCategory = (c: Omit<ExpenseCategory, 'id'>) => localDb.addCategory(c);
export const updateCategory = (id: number, c: Partial<ExpenseCategory>) =>
  localDb.updateCategory(id, c);
export const deleteCategory = (id: number) => localDb.deleteCategory(id);

// Expenses
export const saveExpense = (e: Expense) => localDb.saveExpense(e);
export const deleteExpense = (id: number) => localDb.deleteExpense(id);
export const getAllExpenses = (vid?: number) => localDb.getAllExpenses(vid);
export const getExpensesForPeriod = (start: Date, end: Date, vid?: number) =>
  localDb.getExpensesForPeriod(start, end, vid);
export const getLastOdometer = (vid?: number) => localDb.getLastOdometer(vid);
export const getAnalyticsForPeriod = (start: Date, end: Date, vid?: number) =>
  localDb.getAnalyticsForPeriod(start, end, vid);
export const getAnalyticsSummary = (start: Date | null, end: Date | null, vid?: number) =>
  localDb.getAnalyticsSummary(start, end, vid);

// Maintenance Rules / TO Regulations
export const getAllMaintenanceSettings = (vid?: number) => localDb.getMaintenanceRules(vid);
export const addMaintenanceSetting = (s: Omit<MaintenanceSetting, 'id'>, vid?: number) =>
  localDb.addMaintenanceRule(s, vid);
export const updateMaintenanceSetting = (id: number, s: Partial<MaintenanceSetting>) =>
  localDb.updateMaintenanceRule(id, s);
export const deleteMaintenanceSetting = (id: number) => localDb.deleteMaintenanceRule(id);
export const completeMaintenanceRule = (id: number, options: CompleteMaintenanceOptions) =>
  localDb.completeMaintenanceRule(id, options);
export const seedDefaultMaintenanceForVehicle = (vehicleId: number, currentMileage: number) =>
  localDb.seedDefaultMaintenanceForVehicle(vehicleId, currentMileage);
