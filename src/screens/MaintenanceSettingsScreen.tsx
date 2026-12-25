import React, { useState, useCallback, useLayoutEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
  ScrollView,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import * as db from '../services/db';
import { Vehicle, MaintenanceSetting } from '../types';
import { COLORS } from '../theme/colors';
import {
  calculateMaintenanceStatus,
  formatDate,
  formatNumber,
  STATUS_BG_COLORS,
  STATUS_COLORS,
  STATUS_LABELS,
} from '../utils/maintenance';
import { VehiclePickerModal } from '../components/VehiclePickerModal';
import { DatePickerField } from '../components/DatePickerField';
import { CompleteMaintenanceModal } from '../components/CompleteMaintenanceModal';

const MaintenanceSettingsScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const [settings, setSettings] = useState<MaintenanceSetting[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<number | null | undefined>(
    undefined
  );
  const [vehicleOdometers, setVehicleOdometers] = useState<Record<number, number>>({});
  const [isLoading, setIsLoading] = useState(true);

  const [showFilterPicker, setShowFilterPicker] = useState(false);
  const [showFormVehiclePicker, setShowFormVehiclePicker] = useState(false);

  // Add / Edit modal state
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingSetting, setEditingSetting] = useState<MaintenanceSetting | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formIntervalKm, setFormIntervalKm] = useState('');
  const [formIntervalMonths, setFormIntervalMonths] = useState('');
  const [formLastOdo, setFormLastOdo] = useState('');
  const [formLastDate, setFormLastDate] = useState(new Date());
  const [formVehicleId, setFormVehicleId] = useState<number | null>(null);
  const [formShowOnMain, setFormShowOnMain] = useState(true);

  // Complete modal
  const [completingSetting, setCompletingSetting] = useState<MaintenanceSetting | null>(null);

  const loadData = useCallback(
    async (explicitVehicleId?: number | null) => {
      try {
        const [vehiclesData, defaultVehicle] = await Promise.all([
          db.getAllVehicles(),
          db.getDefaultVehicle(),
        ]);
        setVehicles(vehiclesData);

        let nextVid: number | null;
        if (explicitVehicleId !== undefined) {
          nextVid = explicitVehicleId;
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

        const odoMap: Record<number, number> = {};
        await Promise.all(
          vehiclesData.map(async (v) => {
            if (v.id) {
              odoMap[v.id] = await db.getLastOdometer(v.id);
            }
          })
        );
        setVehicleOdometers(odoMap);

        const rules = await db.getAllMaintenanceSettings(nextVid ?? undefined);
        setSettings(rules);
      } catch (error) {
        Alert.alert('Ошибка', `Не удалось загрузить регламенты ТО: ${error}`);
      } finally {
        setIsLoading(false);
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

  const openAddModal = useCallback(() => {
    const defaultVid = selectedVehicleId ?? vehicles[0]?.id ?? null;
    const defaultOdo = defaultVid ? vehicleOdometers[defaultVid] || 0 : 0;
    setEditingSetting(null);
    setFormTitle('');
    setFormIntervalKm('10000');
    setFormIntervalMonths('12');
    setFormLastOdo(String(defaultOdo));
    setFormLastDate(new Date());
    setFormVehicleId(defaultVid);
    setFormShowOnMain(true);
    setShowFormModal(true);
  }, [selectedVehicleId, vehicles, vehicleOdometers]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <TouchableOpacity
          onPress={openAddModal}
          style={{ marginRight: 16, padding: 4 }}
        >
          <Text style={{ color: COLORS.white, fontSize: 26, fontWeight: '600', lineHeight: 28 }}>
            +
          </Text>
        </TouchableOpacity>
      ),
    });
  }, [navigation, openAddModal]);

  const openEditModal = (setting: MaintenanceSetting) => {
    setEditingSetting(setting);
    setFormTitle(setting.title);
    setFormIntervalKm(String(setting.intervalKm));
    setFormIntervalMonths(
      setting.intervalMonths ? String(setting.intervalMonths) : ''
    );
    setFormLastOdo(String(setting.lastChangedOdometer));
    setFormLastDate(
      setting.lastChangedDate ? new Date(setting.lastChangedDate) : new Date()
    );
    setFormVehicleId(setting.vehicleId ?? vehicles[0]?.id ?? null);
    setFormShowOnMain(setting.showOnMainScreen);
    setShowFormModal(true);
  };

  const handleSaveForm = async () => {
    const title = formTitle.trim();
    const intervalKm = parseInt(formIntervalKm.replace(/\s+/g, ''), 10);
    const intervalMonths = formIntervalMonths.trim()
      ? parseInt(formIntervalMonths.replace(/\s+/g, ''), 10)
      : null;
    const lastOdo = parseInt(formLastOdo.replace(/\s+/g, ''), 10);

    if (!title) {
      Alert.alert('Ошибка', 'Введите название регламента');
      return;
    }
    if (isNaN(intervalKm) || intervalKm < 100) {
      Alert.alert('Ошибка', 'Интервал по пробегу должен быть не менее 100 км');
      return;
    }
    if (intervalMonths !== null && (isNaN(intervalMonths) || intervalMonths <= 0)) {
      Alert.alert('Ошибка', 'Интервал в месяцах должен быть положительным числом');
      return;
    }
    if (isNaN(lastOdo) || lastOdo < 0) {
      Alert.alert('Ошибка', 'Введите корректный пробег последней замены');
      return;
    }

    if (editingSetting?.id) {
      await db.updateMaintenanceSetting(editingSetting.id, {
        title,
        intervalKm,
        intervalMonths,
        lastChangedOdometer: lastOdo,
        lastChangedDate: formLastDate,
        vehicleId: formVehicleId,
        showOnMainScreen: formShowOnMain,
      });
    } else {
      await db.addMaintenanceSetting(
        {
          title,
          intervalKm,
          intervalMonths,
          lastChangedOdometer: lastOdo,
          lastChangedDate: formLastDate,
          showOnMainScreen: formShowOnMain,
          isSystem: false,
          vehicleId: formVehicleId,
        },
        formVehicleId ?? undefined
      );
    }

    setShowFormModal(false);
    loadData();
  };

  const handleDelete = () => {
    if (!editingSetting?.id) return;
    Alert.alert(
      'Удалить регламент?',
      `Удалить «${editingSetting.title}»?`,
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Удалить',
          style: 'destructive',
          onPress: async () => {
            await db.deleteMaintenanceSetting(editingSetting.id!);
            setShowFormModal(false);
            loadData();
          },
        },
      ]
    );
  };

  const handleToggleMain = async (setting: MaintenanceSetting) => {
    if (!setting.id) return;
    await db.updateMaintenanceSetting(setting.id, {
      showOnMainScreen: !setting.showOnMainScreen,
    });
    loadData();
  };

  const handleSeedTemplates = async () => {
    const targetVid = selectedVehicle?.id ?? vehicles[0]?.id;
    if (!targetVid) return;
    const odo = vehicleOdometers[targetVid] || 0;
    await db.seedDefaultMaintenanceForVehicle(targetVid, odo);
    loadData(targetVid);
  };

  const enrichedSettings = useMemo(() => {
    return settings
      .map((item) => {
        const currentOdo = item.vehicleId
          ? vehicleOdometers[item.vehicleId] || item.lastChangedOdometer
          : 0;
        const status = calculateMaintenanceStatus(item, currentOdo);
        return { item, status, currentOdo };
      })
      .sort((a, b) => a.status.overallProgress - b.status.overallProgress);
  }, [settings, vehicleOdometers]);

  const formVehicle = vehicles.find((v) => v.id === formVehicleId) || null;

  if (isLoading) {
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
      {/* Vehicle Filter */}
      <TouchableOpacity
        style={styles.filterBar}
        onPress={() => setShowFilterPicker(true)}
      >
        <View>
          <Text style={styles.filterLabel}>Автомобиль</Text>
          <Text style={styles.filterValue}>
            {selectedVehicle
              ? `${selectedVehicle.name}${selectedVehicle.plate ? ` • ${selectedVehicle.plate}` : ''}`
              : 'Все автомобили'}
          </Text>
        </View>
        <Text style={styles.chevron}>▾</Text>
      </TouchableOpacity>

      {enrichedSettings.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyIcon}>🔧</Text>
          <Text style={styles.emptyTitle}>Нет регламентов ТО</Text>
          <Text style={styles.emptyText}>
            Добавьте правила замены расходников или загрузите стандартный набор.
          </Text>
          {selectedVehicle && (
            <TouchableOpacity
              style={styles.seedButton}
              onPress={handleSeedTemplates}
            >
              <Text style={styles.seedButtonText}>
                Добавить стандартный набор ТО
              </Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <FlatList
          data={enrichedSettings}
          keyExtractor={(entry) => String(entry.item.id)}
          contentContainerStyle={styles.listContent}
          renderItem={({ item: { item, status } }) => {
            const color = STATUS_COLORS[status.level];
            const bg = STATUS_BG_COLORS[status.level];
            return (
              <TouchableOpacity
                style={styles.card}
                activeOpacity={0.85}
                onPress={() => openEditModal(item)}
              >
                <View style={styles.cardHeader}>
                  <View style={styles.cardTitleWrap}>
                    <Text style={styles.cardTitle}>{item.title}</Text>
                    {!selectedVehicle && item.vehicle?.name && (
                      <Text style={styles.cardVehicle}>{item.vehicle.name}</Text>
                    )}
                  </View>
                  <TouchableOpacity
                    onPress={() => handleToggleMain(item)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Text style={styles.starIcon}>
                      {item.showOnMainScreen ? '⭐' : '☆'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.statusRow}>
                  <View style={[styles.badge, { backgroundColor: bg }]}>
                    <Text style={[styles.badgeText, { color }]}>
                      {STATUS_LABELS[status.level]}
                    </Text>
                  </View>
                  <Text style={[styles.statusMain, { color }]}>
                    {status.statusText}
                  </Text>
                </View>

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

                <View style={styles.metaRow}>
                  <Text style={styles.metaText}>
                    Интервал: {formatNumber(item.intervalKm)} км
                    {item.intervalMonths ? ` / ${item.intervalMonths} мес.` : ''}
                  </Text>
                  <Text style={styles.metaText}>
                    Посл.: {formatNumber(item.lastChangedOdometer)} км (
                    {formatDate(item.lastChangedDate)})
                  </Text>
                </View>

                <View style={styles.cardFooter}>
                  <Text style={styles.nextInfo}>След. замена: {status.subText}</Text>
                  <TouchableOpacity
                    style={styles.doneBtn}
                    onPress={() => setCompletingSetting(item)}
                  >
                    <Text style={styles.doneBtnText}>Выполнено ✓</Text>
                  </TouchableOpacity>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}

      {/* Filter Vehicle Picker */}
      <VehiclePickerModal
        visible={showFilterPicker}
        vehicles={vehicles}
        selectedVehicleId={selectedVehicleId}
        includeAllOption
        title="Фильтр по автомобилю"
        onSelect={(v) => {
          const nextId = v?.id ?? null;
          setSelectedVehicleId(nextId);
          loadData(nextId);
        }}
        onClose={() => setShowFilterPicker(false)}
      />

      {/* Add / Edit Rule Modal */}
      <Modal
        visible={showFormModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowFormModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.dialog}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.dialogTitle}>
                {editingSetting ? 'Редактировать регламент' : 'Новый регламент ТО'}
              </Text>

              <View style={styles.field}>
                <Text style={styles.label}>Название</Text>
                <TextInput
                  style={styles.input}
                  value={formTitle}
                  onChangeText={setFormTitle}
                  placeholder="Например: Моторное масло"
                />
              </View>

              <View style={styles.rowFields}>
                <View style={[styles.field, styles.halfField]}>
                  <Text style={styles.label}>Интервал (км)</Text>
                  <TextInput
                    style={styles.input}
                    value={formIntervalKm}
                    onChangeText={setFormIntervalKm}
                    keyboardType="number-pad"
                    placeholder="10000"
                  />
                </View>
                <View style={[styles.field, styles.halfField]}>
                  <Text style={styles.label}>Или раз в (мес.)</Text>
                  <TextInput
                    style={styles.input}
                    value={formIntervalMonths}
                    onChangeText={setFormIntervalMonths}
                    keyboardType="number-pad"
                    placeholder="Необяз."
                  />
                </View>
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Пробег последней замены (км)</Text>
                <TextInput
                  style={styles.input}
                  value={formLastOdo}
                  onChangeText={setFormLastOdo}
                  keyboardType="number-pad"
                  placeholder="0"
                />
              </View>

              <DatePickerField
                label="Дата последней замены"
                value={formLastDate}
                onChange={setFormLastDate}
                maximumDate={new Date()}
              />

              <View style={styles.field}>
                <Text style={styles.label}>Автомобиль</Text>
                <TouchableOpacity
                  style={styles.pickerBtn}
                  onPress={() => setShowFormVehiclePicker(true)}
                >
                  <Text style={styles.pickerBtnText}>
                    {formVehicle
                      ? `${formVehicle.name}${formVehicle.plate ? ` • ${formVehicle.plate}` : ''}`
                      : 'Выберите автомобиль'}
                  </Text>
                  <Text style={styles.chevron}>▾</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Показывать на главном экране</Text>
                <Switch
                  value={formShowOnMain}
                  onValueChange={setFormShowOnMain}
                  trackColor={{ false: COLORS.border, true: COLORS.accent }}
                />
              </View>

              <View style={styles.dialogActions}>
                {editingSetting && (
                  <TouchableOpacity style={styles.btnDanger} onPress={handleDelete}>
                    <Text style={styles.btnDangerText}>Удалить</Text>
                  </TouchableOpacity>
                )}
                <View style={styles.dialogRightActions}>
                  <TouchableOpacity
                    style={styles.btnSecondary}
                    onPress={() => setShowFormModal(false)}
                  >
                    <Text style={styles.btnSecondaryText}>Отмена</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.btnPrimary} onPress={handleSaveForm}>
                    <Text style={styles.btnPrimaryText}>Сохранить</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Form Vehicle Picker */}
      <VehiclePickerModal
        visible={showFormVehiclePicker}
        vehicles={vehicles}
        selectedVehicleId={formVehicleId}
        includeAllOption={false}
        title="Выберите автомобиль"
        onSelect={(v) => {
          if (v?.id) setFormVehicleId(v.id);
        }}
        onClose={() => setShowFormVehiclePicker(false)}
      />

      {/* Complete Maintenance Modal */}
      <CompleteMaintenanceModal
        visible={!!completingSetting}
        setting={completingSetting}
        defaultOdometer={
          completingSetting?.vehicleId
            ? vehicleOdometers[completingSetting.vehicleId] ||
              completingSetting.lastChangedOdometer
            : 0
        }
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
  filterBar: {
    backgroundColor: COLORS.surface,
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 6,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  filterLabel: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  filterValue: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 2,
  },
  chevron: {
    fontSize: 18,
    color: COLORS.textSecondary,
  },
  listContent: {
    padding: 16,
    paddingBottom: 32,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 15,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  cardTitleWrap: {
    flex: 1,
    marginRight: 8,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
  },
  cardVehicle: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  starIcon: {
    fontSize: 22,
    color: COLORS.warning,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  statusMain: {
    fontSize: 14,
    fontWeight: '700',
  },
  progressTrack: {
    height: 6,
    backgroundColor: COLORS.border,
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 10,
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  metaRow: {
    marginBottom: 10,
  },
  metaText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 10,
  },
  nextInfo: {
    fontSize: 12,
    color: COLORS.textSecondary,
    flex: 1,
    marginRight: 8,
  },
  doneBtn: {
    backgroundColor: COLORS.successBg,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.success,
  },
  doneBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.success,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: 10,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 6,
  },
  emptyText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginBottom: 18,
  },
  seedButton: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 10,
  },
  seedButtonText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  dialog: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '88%',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 20,
  },
  dialogTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 16,
  },
  field: {
    marginBottom: 14,
  },
  rowFields: {
    flexDirection: 'row',
    gap: 10,
  },
  halfField: {
    flex: 1,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginBottom: 6,
  },
  input: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    color: COLORS.text,
  },
  pickerBtn: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pickerBtnText: {
    fontSize: 15,
    color: COLORS.text,
    flex: 1,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  switchLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
  dialogActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  dialogRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginLeft: 'auto',
  },
  btnDanger: {
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  btnDangerText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.danger,
  },
  btnSecondary: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  btnSecondaryText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  btnPrimary: {
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
  },
  btnPrimaryText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.white,
  },
});

export default MaintenanceSettingsScreen;
