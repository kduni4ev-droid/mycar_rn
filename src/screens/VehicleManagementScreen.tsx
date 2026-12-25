import React, { useState, useCallback, useLayoutEffect } from 'react';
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
import { Vehicle, FuelType } from '../types';
import { COLORS } from '../theme/colors';
import { formatNumber } from '../utils/maintenance';

const FUEL_TYPES: FuelType[] = ['Бензин', 'Дизель', 'Газ', 'Гибрид', 'Электро'];

const VehicleManagementScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [odometers, setOdometers] = useState<Record<number, number>>({});
  const [isLoading, setIsLoading] = useState(true);

  const [showDialog, setShowDialog] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [name, setName] = useState('');
  const [plate, setPlate] = useState('');
  const [year, setYear] = useState('');
  const [mileage, setMileage] = useState('');
  const [fuelType, setFuelType] = useState<FuelType>('Бензин');
  const [vin, setVin] = useState('');
  const [seedMaintenance, setSeedMaintenance] = useState(true);

  const loadVehicles = useCallback(async () => {
    try {
      const data = await db.getAllVehicles();
      setVehicles(data);
      const odoMap: Record<number, number> = {};
      await Promise.all(
        data.map(async (v) => {
          if (v.id) {
            odoMap[v.id] = await db.getLastOdometer(v.id);
          }
        })
      );
      setOdometers(odoMap);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadVehicles();
    }, [loadVehicles])
  );

  const handleAdd = useCallback(() => {
    setEditingVehicle(null);
    setName('');
    setPlate('');
    setYear('');
    setMileage('');
    setFuelType('Бензин');
    setVin('');
    setSeedMaintenance(true);
    setShowDialog(true);
  }, []);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <TouchableOpacity
          onPress={handleAdd}
          style={{ marginRight: 16, padding: 4 }}
        >
          <Text style={{ color: COLORS.white, fontSize: 26, fontWeight: '600', lineHeight: 28 }}>
            +
          </Text>
        </TouchableOpacity>
      ),
    });
  }, [navigation, handleAdd]);

  const handleEdit = (vehicle: Vehicle) => {
    setEditingVehicle(vehicle);
    setName(vehicle.name);
    setPlate(vehicle.plate || '');
    setYear(vehicle.year ? String(vehicle.year) : '');
    const effectiveMileage = vehicle.id
      ? Math.max(vehicle.currentMileage || 0, odometers[vehicle.id] || 0)
      : vehicle.currentMileage || 0;
    setMileage(effectiveMileage > 0 ? String(effectiveMileage) : '');
    setFuelType((vehicle.fuelType as FuelType) || 'Бензин');
    setVin(vehicle.vin || '');
    setShowDialog(true);
  };

  const handleSave = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      Alert.alert('Ошибка', 'Введите название автомобиля');
      return;
    }

    const parsedYear = year.trim() ? parseInt(year.trim(), 10) : null;
    if (
      parsedYear !== null &&
      (isNaN(parsedYear) || parsedYear < 1900 || parsedYear > 2100)
    ) {
      Alert.alert('Ошибка', 'Введите корректный год выпуска');
      return;
    }

    const parsedMileage = mileage.trim()
      ? parseInt(mileage.replace(/\s+/g, ''), 10)
      : 0;
    if (isNaN(parsedMileage) || parsedMileage < 0) {
      Alert.alert('Ошибка', 'Введите корректный пробег');
      return;
    }

    if (editingVehicle?.id) {
      await db.updateVehicle(editingVehicle.id, {
        name: trimmedName,
        plate: plate.trim() || null,
        year: parsedYear,
        currentMileage: parsedMileage,
        fuelType,
        vin: vin.trim() || null,
      });
    } else {
      await db.addVehicle(
        {
          name: trimmedName,
          plate: plate.trim() || null,
          year: parsedYear,
          currentMileage: parsedMileage,
          fuelType,
          vin: vin.trim() || null,
          isDefault: vehicles.length === 0,
        },
        seedMaintenance
      );
    }

    setShowDialog(false);
    loadVehicles();
  };

  const handleDelete = () => {
    if (!editingVehicle?.id) return;
    if (vehicles.length <= 1) {
      Alert.alert('Нельзя удалить', 'В гараже должен оставаться хотя бы один автомобиль.');
      return;
    }

    Alert.alert(
      'Удалить автомобиль?',
      `Автомобиль «${editingVehicle.name}», все его расходы и регламенты ТО будут удалены безвозвратно.`,
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Удалить',
          style: 'destructive',
          onPress: async () => {
            await db.deleteVehicle(editingVehicle.id!);
            setShowDialog(false);
            loadVehicles();
          },
        },
      ]
    );
  };

  const handleSetDefault = async (vehicleId: number) => {
    await db.setDefaultVehicle(vehicleId);
    loadVehicles();
  };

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
      <FlatList
        data={vehicles}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => {
          const currentOdo = item.id
            ? Math.max(item.currentMileage || 0, odometers[item.id] || 0)
            : item.currentMileage || 0;
          return (
            <TouchableOpacity
              style={[
                styles.vehicleCard,
                item.isDefault && styles.vehicleCardDefault,
              ]}
              onPress={() => handleEdit(item)}
            >
              <View
                style={[
                  styles.vehicleIcon,
                  {
                    backgroundColor: item.isDefault
                      ? COLORS.primary
                      : COLORS.background,
                  },
                ]}
              >
                <Text style={styles.vehicleIconText}>🚗</Text>
              </View>
              <View style={styles.vehicleContent}>
                <Text style={styles.vehicleName}>{item.name}</Text>
                <Text style={styles.vehicleMeta}>
                  {[
                    item.plate || 'Без госномера',
                    item.year ? `${item.year} г.` : null,
                    item.fuelType || null,
                  ]
                    .filter(Boolean)
                    .join(' • ')}
                </Text>
                <Text style={styles.vehicleMileage}>
                  Пробег: {formatNumber(currentOdo)} км
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => item.id && handleSetDefault(item.id)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Text style={styles.starIcon}>
                  {item.isDefault ? '⭐' : '☆'}
                </Text>
              </TouchableOpacity>
            </TouchableOpacity>
          );
        }}
      />

      {/* Add / Edit Vehicle Dialog */}
      <Modal
        visible={showDialog}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDialog(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.dialogContent}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.dialogTitle}>
                {editingVehicle ? 'Редактировать авто' : 'Новый автомобиль'}
              </Text>

              <View style={styles.inputContainer}>
                <Text style={styles.inputLabel}>Название *</Text>
                <TextInput
                  style={styles.input}
                  value={name}
                  onChangeText={setName}
                  placeholder="Например: Toyota Camry"
                />
              </View>

              <View style={styles.rowFields}>
                <View style={[styles.inputContainer, { flex: 1 }]}>
                  <Text style={styles.inputLabel}>Госномер</Text>
                  <TextInput
                    style={styles.input}
                    value={plate}
                    onChangeText={setPlate}
                    placeholder="А123БВ777"
                    autoCapitalize="characters"
                  />
                </View>
                <View style={[styles.inputContainer, { width: 110 }]}>
                  <Text style={styles.inputLabel}>Год</Text>
                  <TextInput
                    style={styles.input}
                    value={year}
                    onChangeText={setYear}
                    placeholder="2020"
                    keyboardType="number-pad"
                    maxLength={4}
                  />
                </View>
              </View>

              <View style={styles.inputContainer}>
                <Text style={styles.inputLabel}>Текущий пробег (км)</Text>
                <TextInput
                  style={styles.input}
                  value={mileage}
                  onChangeText={setMileage}
                  placeholder="Например: 85000"
                  keyboardType="number-pad"
                />
              </View>

              <View style={styles.inputContainer}>
                <Text style={styles.inputLabel}>Тип топлива</Text>
                <View style={styles.fuelRow}>
                  {FUEL_TYPES.map((ft) => {
                    const active = fuelType === ft;
                    return (
                      <TouchableOpacity
                        key={ft}
                        style={[styles.fuelChip, active && styles.fuelChipActive]}
                        onPress={() => setFuelType(ft)}
                      >
                        <Text
                          style={[
                            styles.fuelChipText,
                            active && styles.fuelChipTextActive,
                          ]}
                        >
                          {ft}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={styles.inputContainer}>
                <Text style={styles.inputLabel}>VIN (необязательно)</Text>
                <TextInput
                  style={styles.input}
                  value={vin}
                  onChangeText={setVin}
                  placeholder="17 символов"
                  autoCapitalize="characters"
                  maxLength={17}
                />
              </View>

              {!editingVehicle && (
                <View style={styles.switchRow}>
                  <Text style={styles.switchLabel}>
                    Добавить стандартные регламенты ТО
                  </Text>
                  <Switch
                    value={seedMaintenance}
                    onValueChange={setSeedMaintenance}
                    trackColor={{ false: COLORS.border, true: COLORS.accent }}
                  />
                </View>
              )}

              <View style={styles.dialogButtons}>
                {editingVehicle && (
                  <TouchableOpacity
                    style={styles.dialogButton}
                    onPress={handleDelete}
                  >
                    <Text style={styles.deleteButtonText}>Удалить</Text>
                  </TouchableOpacity>
                )}
                <View style={styles.dialogRightButtons}>
                  <TouchableOpacity
                    style={styles.dialogButton}
                    onPress={() => setShowDialog(false)}
                  >
                    <Text style={styles.dialogButtonText}>Отмена</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.dialogButton, styles.dialogButtonPrimary]}
                    onPress={handleSave}
                  >
                    <Text style={styles.dialogButtonTextPrimary}>
                      {editingVehicle ? 'Сохранить' : 'Добавить'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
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
  listContent: {
    padding: 16,
  },
  vehicleCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  vehicleCardDefault: {
    borderColor: COLORS.accent,
  },
  vehicleIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  vehicleIconText: {
    fontSize: 22,
  },
  vehicleContent: {
    flex: 1,
  },
  vehicleName: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
  },
  vehicleMeta: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  vehicleMileage: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.accent,
    marginTop: 4,
  },
  starIcon: {
    fontSize: 24,
    color: COLORS.warning,
    marginLeft: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  dialogContent: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 20,
    width: '100%',
    maxWidth: 420,
    maxHeight: '88%',
  },
  dialogTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 16,
    textAlign: 'center',
    color: COLORS.text,
  },
  rowFields: {
    flexDirection: 'row',
    gap: 10,
  },
  inputContainer: {
    marginBottom: 14,
  },
  inputLabel: {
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
  fuelRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  fuelChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  fuelChipActive: {
    backgroundColor: COLORS.accentLight,
    borderColor: COLORS.accent,
  },
  fuelChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  fuelChipTextActive: {
    color: COLORS.accent,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  switchLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
    flex: 1,
    marginRight: 10,
  },
  dialogButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  dialogRightButtons: {
    flexDirection: 'row',
    marginLeft: 'auto',
    gap: 8,
  },
  dialogButton: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 10,
  },
  dialogButtonPrimary: {
    backgroundColor: COLORS.primary,
  },
  dialogButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  dialogButtonTextPrimary: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.white,
  },
  deleteButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.danger,
  },
});

export default VehicleManagementScreen;
