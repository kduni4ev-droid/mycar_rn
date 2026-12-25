import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  TextInput,
  Alert,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import * as db from '../services/db';
import { Vehicle, Expense, MaintenanceSetting } from '../types';
import { COLORS } from '../theme/colors';
import {
  calculateMaintenanceStatus,
  formatDate,
  formatMoney,
  formatNumber,
  getCategoryIcon,
  STATUS_BG_COLORS,
  STATUS_COLORS,
  STATUS_LABELS,
} from '../utils/maintenance';
import { VehiclePickerModal } from '../components/VehiclePickerModal';
import { CompleteMaintenanceModal } from '../components/CompleteMaintenanceModal';

const MainScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const [isInitializing, setIsInitializing] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<number | null | undefined>(
    undefined
  );
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [maintenanceSettings, setMaintenanceSettings] = useState<MaintenanceSetting[]>([]);

  const [showVehiclePicker, setShowVehiclePicker] = useState(false);
  const [showMileageModal, setShowMileageModal] = useState(false);
  const [mileageInput, setMileageInput] = useState('');
  const [completingSetting, setCompletingSetting] = useState<MaintenanceSetting | null>(null);

  const loadData = useCallback(
    async (explicitVehicleId?: number | null) => {
      try {
        const [vehiclesData, defaultVehicle, expensesData] = await Promise.all([
          db.getAllVehicles(),
          db.getDefaultVehicle(),
          db.getAllExpenses(),
        ]);

        setVehicles(vehiclesData);
        setExpenses(expensesData);

        let nextVehicleId: number | null;
        if (explicitVehicleId !== undefined) {
          nextVehicleId = explicitVehicleId;
        } else if (selectedVehicleId === undefined) {
          nextVehicleId = defaultVehicle?.id ?? vehiclesData[0]?.id ?? null;
        } else if (
          selectedVehicleId !== null &&
          !vehiclesData.some((v) => v.id === selectedVehicleId)
        ) {
          nextVehicleId = defaultVehicle?.id ?? vehiclesData[0]?.id ?? null;
        } else {
          nextVehicleId = selectedVehicleId;
        }

        setSelectedVehicleId(nextVehicleId);

        if (nextVehicleId !== null) {
          const rules = await db.getAllMaintenanceSettings(nextVehicleId);
          setMaintenanceSettings(rules);
        } else {
          const allRules = await db.getAllMaintenanceSettings();
          setMaintenanceSettings(allRules);
        }
      } finally {
        setIsInitializing(false);
        setRefreshing(false);
      }
    },
    [selectedVehicleId]
  );

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) || null,
    [vehicles, selectedVehicleId]
  );

  const filteredExpenses = useMemo(
    () =>
      selectedVehicle
        ? expenses.filter((e) => e.vehicleId === selectedVehicle.id)
        : expenses,
    [expenses, selectedVehicle]
  );

  const effectiveOdometer = useMemo(() => {
    if (!selectedVehicle) return 0;
    const expMax =
      filteredExpenses.length > 0
        ? Math.max(...filteredExpenses.map((e) => e.odometer || 0))
        : 0;
    const ruleMax =
      maintenanceSettings.length > 0
        ? Math.max(...maintenanceSettings.map((s) => s.lastChangedOdometer || 0))
        : 0;
    return Math.max(selectedVehicle.currentMileage || 0, expMax, ruleMax);
  }, [selectedVehicle, filteredExpenses, maintenanceSettings]);

  const enrichedMaintenance = useMemo(() => {
    const vehicleOdoMap = new Map<number, number>();
    vehicles.forEach((v) => {
      if (v.id) vehicleOdoMap.set(v.id, v.currentMileage || 0);
    });
    expenses.forEach((e) => {
      if (e.vehicleId) {
        const cur = vehicleOdoMap.get(e.vehicleId) || 0;
        if (e.odometer > cur) vehicleOdoMap.set(e.vehicleId, e.odometer);
      }
    });

    const source = maintenanceSettings.filter((s) => s.showOnMainScreen);
    const list = source.length > 0 ? source : maintenanceSettings;

    return list
      .map((item) => {
        const odo = selectedVehicle
          ? effectiveOdometer
          : item.vehicleId
          ? vehicleOdoMap.get(item.vehicleId) || item.lastChangedOdometer
          : 0;
        const status = calculateMaintenanceStatus(item, odo);
        return { item, status, odo };
      })
      .sort((a, b) => a.status.overallProgress - b.status.overallProgress);
  }, [maintenanceSettings, selectedVehicle, effectiveOdometer, vehicles, expenses]);

  const urgentCounts = useMemo(() => {
    let overdue = 0;
    let soon = 0;
    for (const entry of enrichedMaintenance) {
      if (entry.status.level === 'overdue') overdue++;
      else if (entry.status.level === 'soon') soon++;
    }
    return { overdue, soon };
  }, [enrichedMaintenance]);

  const totalExpenses = useMemo(
    () => filteredExpenses.reduce((sum, item) => sum + item.amount, 0),
    [filteredExpenses]
  );

  const handleVehicleSelect = (vehicle: Vehicle | null) => {
    const nextId = vehicle?.id ?? null;
    setSelectedVehicleId(nextId);
    loadData(nextId);
  };

  const handleOpenMileageModal = () => {
    if (!selectedVehicle) return;
    setMileageInput(effectiveOdometer > 0 ? String(effectiveOdometer) : '');
    setShowMileageModal(true);
  };

  const handleSaveMileage = async () => {
    if (!selectedVehicle?.id) return;
    const parsed = parseInt(mileageInput.replace(/\s+/g, ''), 10);
    if (isNaN(parsed) || parsed < 0) {
      Alert.alert('Ошибка', 'Введите корректный пробег');
      return;
    }
    await db.updateVehicleMileage(selectedVehicle.id, parsed);
    setShowMileageModal(false);
    loadData(selectedVehicle.id);
  };

  if (isInitializing) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadData();
            }}
          />
        }
      >
        {/* Vehicle Header Card */}
        <View style={styles.vehicleCard}>
          <TouchableOpacity
            style={styles.vehicleSelector}
            onPress={() => setShowVehiclePicker(true)}
          >
            <View style={styles.vehicleLeft}>
              <View style={styles.vehicleAvatar}>
                <Text style={styles.vehicleAvatarText}>
                  {selectedVehicle ? '🚗' : '🚘'}
                </Text>
              </View>
              <View style={styles.vehicleInfo}>
                <Text style={styles.vehicleName} numberOfLines={1}>
                  {selectedVehicle ? selectedVehicle.name : 'Все автомобили'}
                </Text>
                <Text style={styles.vehicleMeta} numberOfLines={1}>
                  {selectedVehicle
                    ? [
                        selectedVehicle.plate || null,
                        selectedVehicle.year ? `${selectedVehicle.year} г.` : null,
                        selectedVehicle.fuelType || null,
                      ]
                        .filter(Boolean)
                        .join(' • ') || 'Нажмите, чтобы сменить авто'
                    : `Автомобилей в гараже: ${vehicles.length}`}
                </Text>
              </View>
            </View>
            <Text style={styles.chevron}>▾</Text>
          </TouchableOpacity>

          {selectedVehicle && (
            <View style={styles.odometerBar}>
              <View>
                <Text style={styles.odometerLabel}>Текущий пробег</Text>
                <Text style={styles.odometerValue}>
                  {formatNumber(effectiveOdometer)} км
                </Text>
              </View>
              <TouchableOpacity
                style={styles.updateMileageBtn}
                onPress={handleOpenMileageModal}
              >
                <Text style={styles.updateMileageBtnText}>Обновить пробег</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Urgent Maintenance Banner */}
        {(urgentCounts.overdue > 0 || urgentCounts.soon > 0) && (
          <TouchableOpacity
            style={[
              styles.alertBanner,
              {
                backgroundColor:
                  urgentCounts.overdue > 0 ? COLORS.dangerBg : COLORS.warningBg,
                borderColor:
                  urgentCounts.overdue > 0 ? COLORS.danger : COLORS.warning,
              },
            ]}
            onPress={() => navigation.navigate('MaintenanceSettings')}
          >
            <Text style={styles.alertIcon}>
              {urgentCounts.overdue > 0 ? '⚠️' : '🔔'}
            </Text>
            <View style={styles.alertTextWrap}>
              <Text
                style={[
                  styles.alertTitle,
                  {
                    color:
                      urgentCounts.overdue > 0 ? COLORS.danger : '#B45309',
                  },
                ]}
              >
                {urgentCounts.overdue > 0
                  ? `Требуется замена: ${urgentCounts.overdue}`
                  : `Скоро плановое ТО: ${urgentCounts.soon}`}
              </Text>
              <Text style={styles.alertSub}>
                Нажмите на карточку ниже, чтобы отметить выполнение
              </Text>
            </View>
          </TouchableOpacity>
        )}

        {/* Maintenance Monitoring Section */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Состояние и ТО</Text>
          <TouchableOpacity
            onPress={() => navigation.navigate('MaintenanceSettings')}
          >
            <Text style={styles.sectionLink}>Все регламенты →</Text>
          </TouchableOpacity>
        </View>

        {enrichedMaintenance.length === 0 ? (
          <TouchableOpacity
            style={styles.emptyMaintenanceCard}
            onPress={() => navigation.navigate('MaintenanceSettings')}
          >
            <Text style={styles.emptyMaintenanceText}>
              Регламенты ТО не настроены. Нажмите, чтобы добавить →
            </Text>
          </TouchableOpacity>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.maintenanceScroll}
          >
            {enrichedMaintenance.map(({ item, status }) => {
              const color = STATUS_COLORS[status.level];
              const bg = STATUS_BG_COLORS[status.level];
              return (
                <TouchableOpacity
                  key={item.id}
                  style={styles.maintenanceCard}
                  activeOpacity={0.85}
                  onPress={() => setCompletingSetting(item)}
                >
                  <View style={styles.maintenanceTop}>
                    <View style={[styles.statusBadge, { backgroundColor: bg }]}>
                      <Text style={[styles.statusBadgeText, { color }]}>
                        {STATUS_LABELS[status.level]}
                      </Text>
                    </View>
                    {!selectedVehicle && item.vehicle?.name && (
                      <Text style={styles.cardVehicleTag} numberOfLines={1}>
                        {item.vehicle.name}
                      </Text>
                    )}
                  </View>

                  <Text style={styles.maintenanceTitle} numberOfLines={2}>
                    {item.title}
                  </Text>

                  <Text style={[styles.maintenanceMainStat, { color }]}>
                    {status.statusText}
                  </Text>
                  <Text style={styles.maintenanceSubStat} numberOfLines={1}>
                    {status.subText}
                  </Text>

                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${Math.max(4, status.overallProgress * 100)}%`,
                          backgroundColor: color,
                        },
                      ]}
                    />
                  </View>

                  <Text style={styles.cardActionHint}>Отметить замену ✓</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        {/* Expenses Summary Card */}
        <TouchableOpacity
          style={styles.summaryCard}
          onPress={() => navigation.navigate('Analytics')}
        >
          <View>
            <Text style={styles.summaryLabel}>Расходы за всё время</Text>
            <Text style={styles.summarySub}>
              Записей: {filteredExpenses.length} • Открыть аналитику →
            </Text>
          </View>
          <Text style={styles.summaryAmount}>{formatMoney(totalExpenses)}</Text>
        </TouchableOpacity>

        {/* Expense History */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>История событий</Text>
          {filteredExpenses.length > 0 && (
            <Text style={styles.countLabel}>{filteredExpenses.length}</Text>
          )}
        </View>

        {filteredExpenses.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>📋</Text>
            <Text style={styles.emptyTitle}>Событий пока нет</Text>
            <Text style={styles.emptyText}>
              Нажмите «+», чтобы добавить заправку, ТО или ремонт.
            </Text>
          </View>
        ) : (
          filteredExpenses.map((item) => {
            const categoryName = item.category?.name || 'Без категории';
            const vehicleName = item.vehicle?.name || '';
            return (
              <TouchableOpacity
                key={item.id}
                style={styles.expenseItem}
                onPress={() =>
                  navigation.navigate('AddExpense', { expense: item })
                }
              >
                <View style={styles.expenseIcon}>
                  <Text style={styles.expenseIconText}>
                    {getCategoryIcon(categoryName)}
                  </Text>
                </View>
                <View style={styles.expenseBody}>
                  <Text style={styles.expenseCategory}>{categoryName}</Text>
                  <Text style={styles.expenseSubtitle} numberOfLines={1}>
                    {[
                      formatDate(item.date),
                      `${formatNumber(item.odometer)} км`,
                      item.liters ? `${item.liters} л` : null,
                      !selectedVehicle && vehicleName ? vehicleName : null,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </Text>
                  {!!item.comment && (
                    <Text style={styles.expenseComment} numberOfLines={1}>
                      {item.comment}
                    </Text>
                  )}
                </View>
                <Text style={styles.expenseAmount}>
                  -{formatMoney(item.amount)}
                </Text>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

      {/* Floating Action Button */}
      <TouchableOpacity
        style={styles.fab}
        activeOpacity={0.85}
        onPress={() =>
          navigation.navigate('AddExpense', {
            vehicleId: selectedVehicle?.id,
          })
        }
      >
        <Text style={styles.fabText}>+</Text>
      </TouchableOpacity>

      {/* Vehicle Picker */}
      <VehiclePickerModal
        visible={showVehiclePicker}
        vehicles={vehicles}
        selectedVehicleId={selectedVehicleId}
        includeAllOption
        onSelect={handleVehicleSelect}
        onClose={() => setShowVehiclePicker(false)}
      />

      {/* Quick Mileage Update Modal */}
      <Modal
        visible={showMileageModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowMileageModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.mileageDialog}>
            <Text style={styles.mileageDialogTitle}>Обновить пробег</Text>
            <Text style={styles.mileageDialogSub}>
              {selectedVehicle?.name}
            </Text>
            <TextInput
              style={styles.mileageInput}
              value={mileageInput}
              onChangeText={setMileageInput}
              keyboardType="number-pad"
              placeholder="Текущий пробег (км)"
              autoFocus
            />
            <View style={styles.mileageActions}>
              <TouchableOpacity
                style={styles.mileageBtnCancel}
                onPress={() => setShowMileageModal(false)}
              >
                <Text style={styles.mileageBtnCancelText}>Отмена</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.mileageBtnSave}
                onPress={handleSaveMileage}
              >
                <Text style={styles.mileageBtnSaveText}>Сохранить</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* One-tap Complete Maintenance Modal */}
      <CompleteMaintenanceModal
        visible={!!completingSetting}
        setting={completingSetting}
        defaultOdometer={effectiveOdometer}
        onClose={() => setCompletingSetting(null)}
        onCompleted={() => loadData()}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 96,
  },
  vehicleCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
  },
  vehicleSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  vehicleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  vehicleAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.accentLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  vehicleAvatarText: {
    fontSize: 22,
  },
  vehicleInfo: {
    flex: 1,
  },
  vehicleName: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.text,
  },
  vehicleMeta: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  chevron: {
    fontSize: 18,
    color: COLORS.textSecondary,
    marginLeft: 8,
  },
  odometerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  odometerLabel: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  odometerValue: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.text,
    marginTop: 2,
  },
  updateMileageBtn: {
    backgroundColor: COLORS.accentLight,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  updateMileageBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.accent,
  },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
  },
  alertIcon: {
    fontSize: 22,
    marginRight: 10,
  },
  alertTextWrap: {
    flex: 1,
  },
  alertTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  alertSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.text,
  },
  sectionLink: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.accent,
  },
  countLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  maintenanceScroll: {
    paddingBottom: 6,
    marginBottom: 16,
  },
  maintenanceCard: {
    width: 196,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    marginRight: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
  },
  maintenanceTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  cardVehicleTag: {
    fontSize: 11,
    color: COLORS.textMuted,
    maxWidth: 75,
    marginLeft: 4,
  },
  maintenanceTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
    minHeight: 36,
    marginBottom: 6,
  },
  maintenanceMainStat: {
    fontSize: 14,
    fontWeight: '700',
  },
  maintenanceSubStat: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
    marginBottom: 10,
  },
  progressTrack: {
    height: 6,
    backgroundColor: COLORS.border,
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  cardActionHint: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.accent,
  },
  emptyMaintenanceCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyMaintenanceText: {
    fontSize: 14,
    color: COLORS.accent,
    fontWeight: '600',
  },
  summaryCard: {
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    padding: 18,
    marginBottom: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 14,
    color: '#CBD5E1',
    fontWeight: '600',
  },
  summarySub: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 4,
  },
  summaryAmount: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.white,
  },
  expenseItem: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  expenseIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  expenseIconText: {
    fontSize: 20,
  },
  expenseBody: {
    flex: 1,
    marginRight: 8,
  },
  expenseCategory: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
  },
  expenseSubtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  expenseComment: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  expenseAmount: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.danger,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 40,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyIcon: {
    fontSize: 44,
    marginBottom: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 4,
  },
  emptyText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
    paddingHorizontal: 24,
  },
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 20,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.accent,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
  },
  fabText: {
    fontSize: 30,
    color: COLORS.white,
    fontWeight: '600',
    lineHeight: 34,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  mileageDialog: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 20,
  },
  mileageDialogTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
  },
  mileageDialogSub: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 16,
  },
  mileageInput: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 17,
    fontWeight: '600',
    borderWidth: 1,
    borderColor: COLORS.border,
    color: COLORS.text,
  },
  mileageActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 16,
    gap: 10,
  },
  mileageBtnCancel: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
  },
  mileageBtnCancelText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  mileageBtnSave: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: COLORS.accent,
  },
  mileageBtnSaveText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.white,
  },
});

export default MainScreen;
