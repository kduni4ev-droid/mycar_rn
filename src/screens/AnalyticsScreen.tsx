import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import * as db from '../services/db';
import { Vehicle, AnalyticsSummary } from '../types';
import { COLORS } from '../theme/colors';
import {
  formatDate,
  formatMoney,
  formatNumber,
  getCategoryIcon,
} from '../utils/maintenance';
import { VehiclePickerModal } from '../components/VehiclePickerModal';
import { DatePickerField } from '../components/DatePickerField';

type PeriodTab = 'week' | 'month' | 'year' | 'all' | 'custom';

const TABS: Array<{ key: PeriodTab; label: string }> = [
  { key: 'week', label: 'Неделя' },
  { key: 'month', label: 'Месяц' },
  { key: 'year', label: 'Год' },
  { key: 'all', label: 'Всё' },
  { key: 'custom', label: 'Период' },
];

const BAR_COLORS = [
  '#2563EB',
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#8B5CF6',
  '#06B6D4',
  '#EC4899',
];

const getRangeForTab = (tab: PeriodTab): { start: Date | null; end: Date | null } => {
  const now = new Date();
  if (tab === 'week') {
    const day = now.getDay();
    const monday = new Date(now);
    monday.setDate(now.getDate() - (day === 0 ? 6 : day - 1));
    monday.setHours(0, 0, 0, 0);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    sunday.setHours(23, 59, 59, 999);
    return { start: monday, end: sunday };
  }
  if (tab === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    return { start, end };
  }
  if (tab === 'year') {
    const start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
    return { start, end };
  }
  return { start: null, end: null };
};

const AnalyticsScreen: React.FC = () => {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<number | null | undefined>(
    undefined
  );
  const [selectedTab, setSelectedTab] = useState<PeriodTab>('month');
  const [customStart, setCustomStart] = useState<Date>(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return d;
  });
  const [customEnd, setCustomEnd] = useState<Date>(() => new Date());
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showVehiclePicker, setShowVehiclePicker] = useState(false);

  const loadAnalytics = useCallback(
    async (
      tab: PeriodTab,
      vehicleIdOverride?: number | null,
      cStart?: Date,
      cEnd?: Date
    ) => {
      try {
        const [vehiclesData, defaultVehicle] = await Promise.all([
          db.getAllVehicles(),
          db.getDefaultVehicle(),
        ]);
        setVehicles(vehiclesData);

        let nextVid: number | null;
        if (vehicleIdOverride !== undefined) {
          nextVid = vehicleIdOverride;
        } else if (selectedVehicleId === undefined) {
          nextVid = defaultVehicle?.id ?? vehiclesData[0]?.id ?? null;
        } else if (
          selectedVehicleId !== null &&
          !vehiclesData.some((v) => v.id === selectedVehicleId)
        ) {
          nextVid = defaultVehicle?.id ?? vehiclesData[0]?.id ?? null;
        } else {
          nextVid = selectedVehicleId;
        }
        setSelectedVehicleId(nextVid);

        const range =
          tab === 'custom'
            ? { start: cStart || customStart, end: cEnd || customEnd }
            : getRangeForTab(tab);

        const data = await db.getAnalyticsSummary(
          range.start,
          range.end,
          nextVid ?? undefined
        );
        setSummary(data);
      } finally {
        setIsLoading(false);
      }
    },
    [selectedVehicleId, customStart, customEnd]
  );

  useFocusEffect(
    useCallback(() => {
      loadAnalytics(selectedTab);
    }, [loadAnalytics, selectedTab])
  );

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) || null,
    [vehicles, selectedVehicleId]
  );

  const periodLabel = useMemo(() => {
    if (selectedTab === 'all') return 'За всё время';
    const range =
      selectedTab === 'custom'
        ? { start: customStart, end: customEnd }
        : getRangeForTab(selectedTab);
    if (!range.start || !range.end) return 'За всё время';
    return `${formatDate(range.start)} — ${formatDate(range.end)}`;
  }, [selectedTab, customStart, customEnd]);

  const handleTabPress = (tab: PeriodTab) => {
    setSelectedTab(tab);
    loadAnalytics(tab, selectedVehicleId);
  };

  if (isLoading && !summary) {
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
      >
        {/* Vehicle Picker */}
        <TouchableOpacity
          style={styles.vehiclePicker}
          onPress={() => setShowVehiclePicker(true)}
        >
          <View>
            <Text style={styles.vehiclePickerLabel}>Автомобиль</Text>
            <Text style={styles.vehiclePickerValue}>
              {selectedVehicle
                ? `${selectedVehicle.name}${
                    selectedVehicle.plate ? ` • ${selectedVehicle.plate}` : ''
                  }`
                : 'Все автомобили'}
            </Text>
          </View>
          <Text style={styles.chevron}>▾</Text>
        </TouchableOpacity>

        {/* Period Tabs */}
        <View style={styles.tabsContainer}>
          {TABS.map((tab) => {
            const active = selectedTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[styles.tab, active && styles.tabActive]}
                onPress={() => handleTabPress(tab.key)}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Custom Range Pickers */}
        {selectedTab === 'custom' && (
          <View style={styles.customRangeRow}>
            <View style={{ flex: 1 }}>
              <DatePickerField
                label="С даты"
                value={customStart}
                onChange={(d) => {
                  setCustomStart(d);
                  loadAnalytics('custom', selectedVehicleId, d, customEnd);
                }}
              />
            </View>
            <View style={{ flex: 1 }}>
              <DatePickerField
                label="По дату"
                value={customEnd}
                onChange={(d) => {
                  setCustomEnd(d);
                  loadAnalytics('custom', selectedVehicleId, customStart, d);
                }}
              />
            </View>
          </View>
        )}

        <Text style={styles.periodText}>Период: {periodLabel}</Text>

        {/* Total Summary Card */}
        <View style={styles.totalCard}>
          <View>
            <Text style={styles.totalLabel}>Итого потрачено</Text>
            <Text style={styles.totalSub}>
              Операций: {summary?.expenseCount ?? 0}
            </Text>
          </View>
          <Text style={styles.totalAmount}>
            {formatMoney(summary?.totalAmount ?? 0)}
          </Text>
        </View>

        {/* Metrics Grid */}
        <View style={styles.metricsGrid}>
          <View style={styles.metricCard}>
            <Text style={styles.metricLabel}>Пробег</Text>
            <Text style={styles.metricValue}>
              {summary && summary.distanceKm > 0
                ? `${formatNumber(summary.distanceKm)} км`
                : '—'}
            </Text>
          </View>
          <View style={styles.metricCard}>
            <Text style={styles.metricLabel}>Стоимость 1 км</Text>
            <Text style={styles.metricValue}>
              {summary?.costPerKm != null
                ? `${summary.costPerKm.toFixed(1)} ₽`
                : '—'}
            </Text>
          </View>
          <View style={styles.metricCard}>
            <Text style={styles.metricLabel}>Ср. расход</Text>
            <Text style={styles.metricValue}>
              {summary?.avgFuelPer100Km != null
                ? `${summary.avgFuelPer100Km.toFixed(1)} л/100`
                : '—'}
            </Text>
          </View>
          <View style={styles.metricCard}>
            <Text style={styles.metricLabel}>Топливо</Text>
            <Text style={styles.metricValue}>
              {summary && summary.totalLiters > 0
                ? `${summary.totalLiters.toFixed(1)} л`
                : '—'}
            </Text>
          </View>
        </View>

        {/* Category Breakdown */}
        <Text style={styles.sectionTitle}>Структура расходов</Text>

        {!summary || summary.byCategory.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>📊</Text>
            <Text style={styles.emptyText}>Нет данных за выбранный период</Text>
          </View>
        ) : (
          summary.byCategory.map((item, idx) => {
            const color = BAR_COLORS[idx % BAR_COLORS.length];
            return (
              <View key={item.category} style={styles.categoryItem}>
                <View style={styles.categoryHeader}>
                  <Text style={styles.categoryName}>
                    {getCategoryIcon(item.category)}  {item.category}
                  </Text>
                  <Text style={styles.categoryAmount}>
                    {formatMoney(item.amount)} ({(item.percentage * 100).toFixed(1)}%)
                  </Text>
                </View>
                <View style={styles.progressBarContainer}>
                  <View
                    style={[
                      styles.progressBar,
                      {
                        width: `${Math.max(2, item.percentage * 100)}%`,
                        backgroundColor: color,
                      },
                    ]}
                  />
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      <VehiclePickerModal
        visible={showVehiclePicker}
        vehicles={vehicles}
        selectedVehicleId={selectedVehicleId}
        includeAllOption
        onSelect={(v) => {
          const nextId = v?.id ?? null;
          setSelectedVehicleId(nextId);
          loadAnalytics(selectedTab, nextId);
        }}
        onClose={() => setShowVehiclePicker(false)}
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
    paddingBottom: 32,
  },
  vehiclePicker: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  vehiclePickerLabel: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  vehiclePickerValue: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 2,
  },
  chevron: {
    fontSize: 18,
    color: COLORS.textSecondary,
  },
  tabsContainer: {
    flexDirection: 'row',
    marginBottom: 12,
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tab: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
    borderRadius: 8,
  },
  tabActive: {
    backgroundColor: COLORS.primary,
  },
  tabText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  tabTextActive: {
    color: COLORS.white,
  },
  customRangeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  periodText: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginBottom: 12,
  },
  totalCard: {
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    padding: 18,
    marginBottom: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: {
    fontSize: 14,
    color: '#CBD5E1',
    fontWeight: '600',
  },
  totalSub: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 4,
  },
  totalAmount: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.white,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  metricCard: {
    width: '48%',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  metricLabel: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginBottom: 4,
  },
  metricValue: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.text,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 10,
  },
  categoryItem: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  categoryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  categoryName: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
  },
  categoryAmount: {
    fontSize: 13,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  progressBarContainer: {
    height: 8,
    backgroundColor: COLORS.background,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    borderRadius: 4,
  },
  emptyState: {
    paddingVertical: 40,
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyIcon: {
    fontSize: 40,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 15,
    color: COLORS.textSecondary,
  },
});

export default AnalyticsScreen;
