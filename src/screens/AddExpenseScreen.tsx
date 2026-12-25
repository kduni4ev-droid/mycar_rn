import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import * as db from '../services/db';
import { Expense, ExpenseCategory, Vehicle } from '../types';
import { COLORS } from '../theme/colors';
import {
  getCategoryIcon,
  isFuelCategoryName,
  parseNumericInput,
} from '../utils/maintenance';
import { VehiclePickerModal } from '../components/VehiclePickerModal';
import { DatePickerField } from '../components/DatePickerField';

type AddExpenseRouteParams = {
  AddExpense: { expense?: Expense; vehicleId?: number };
};

const AddExpenseScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<AddExpenseRouteParams, 'AddExpense'>>();
  const expense = route.params?.expense;
  const initialVehicleId = route.params?.vehicleId;

  const [amount, setAmount] = useState('');
  const [odometer, setOdometer] = useState('');
  const [comment, setComment] = useState('');
  const [liters, setLiters] = useState('');
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<ExpenseCategory | null>(null);
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [isLoading, setIsLoading] = useState(true);

  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [showVehiclePicker, setShowVehiclePicker] = useState(false);
  const [showAddCategoryDialog, setShowAddCategoryDialog] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');

  const isEditing = !!expense;

  useEffect(() => {
    loadInitialData();
  }, []);

  const loadInitialData = async () => {
    const [categoriesData, vehiclesData, defaultVehicle] = await Promise.all([
      db.getAllCategories(),
      db.getAllVehicles(),
      db.getDefaultVehicle(),
    ]);

    if (isEditing && expense) {
      setAmount(String(expense.amount));
      setOdometer(String(expense.odometer));
      setComment(expense.comment || '');
      setLiters(expense.liters ? String(expense.liters) : '');
      setSelectedDate(new Date(expense.date));

      const category = categoriesData.find((c) => c.id === expense.categoryId);
      setSelectedCategory(category || categoriesData[0] || null);

      const vehicle = vehiclesData.find((v) => v.id === expense.vehicleId);
      setSelectedVehicle(vehicle || vehiclesData[0] || null);
    } else {
      const targetVehicle =
        vehiclesData.find((v) => v.id === initialVehicleId) ||
        vehiclesData.find((v) => v.id === defaultVehicle?.id) ||
        vehiclesData[0] ||
        null;

      setSelectedVehicle(targetVehicle);

      if (targetVehicle?.id) {
        const lastOdo = await db.getLastOdometer(targetVehicle.id);
        if (lastOdo > 0) {
          setOdometer(String(lastOdo));
        }
      }

      const fuelCategory = categoriesData.find((c) => isFuelCategoryName(c.name));
      setSelectedCategory(fuelCategory || categoriesData[0] || null);
    }

    setCategories(categoriesData);
    setVehicles(vehiclesData);
    setIsLoading(false);
  };

  const handleVehicleChange = async (vehicle: Vehicle | null) => {
    if (!vehicle) return;
    setSelectedVehicle(vehicle);
    if (!isEditing && vehicle.id) {
      const lastOdo = await db.getLastOdometer(vehicle.id);
      setOdometer(lastOdo > 0 ? String(lastOdo) : '');
    }
  };

  const handleSave = async () => {
    const parsedAmount = parseNumericInput(amount);
    const parsedOdo = parseInt(odometer.replace(/\s+/g, ''), 10);

    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      Alert.alert('Ошибка', 'Введите корректную сумму расхода');
      return;
    }
    if (isNaN(parsedOdo) || parsedOdo < 0) {
      Alert.alert('Ошибка', 'Введите корректный пробег');
      return;
    }
    if (!selectedCategory) {
      Alert.alert('Ошибка', 'Выберите категорию');
      return;
    }

    let parsedLiters: number | null = null;
    if (isFuelCategoryName(selectedCategory.name) && liters.trim()) {
      const val = parseNumericInput(liters);
      if (isNaN(val) || val <= 0) {
        Alert.alert('Ошибка', 'Введите корректное количество литров');
        return;
      }
      parsedLiters = val;
    }

    const expenseData: Expense = {
      id: expense?.id,
      date: selectedDate,
      amount: parsedAmount,
      odometer: parsedOdo,
      categoryId: selectedCategory.id,
      vehicleId: selectedVehicle?.id,
      liters: parsedLiters,
      comment: comment.trim() || null,
    };

    await db.saveExpense(expenseData);
    navigation.goBack();
  };

  const handleDelete = () => {
    if (!expense?.id) return;
    Alert.alert(
      'Удалить запись?',
      'Вы уверены, что хотите безвозвратно удалить это событие?',
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Удалить',
          style: 'destructive',
          onPress: async () => {
            await db.deleteExpense(expense.id!);
            navigation.goBack();
          },
        },
      ]
    );
  };

  const handleAddCategory = async () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) {
      Alert.alert('Ошибка', 'Введите название категории');
      return;
    }

    const created = await db.addCategory({ name: trimmed, isSystem: false });
    const updatedCategories = await db.getAllCategories();

    setCategories(updatedCategories);
    setSelectedCategory(created);
    setNewCategoryName('');
    setShowAddCategoryDialog(false);
  };

  const isFuel = isFuelCategoryName(selectedCategory?.name);
  const pricePerLiter = (() => {
    const a = parseNumericInput(amount);
    const l = parseNumericInput(liters);
    if (!isNaN(a) && !isNaN(l) && a > 0 && l > 0) {
      return (a / l).toFixed(2);
    }
    return null;
  })();

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.headerBtn}
        >
          <Text style={styles.backButton}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {isEditing ? 'Редактирование записи' : 'Новая запись'}
        </Text>
        {isEditing ? (
          <TouchableOpacity onPress={handleDelete} style={styles.headerBtn}>
            <Text style={styles.deleteButton}>🗑️</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.headerBtn} />
        )}
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.content}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Category Picker */}
          <Text style={styles.inputLabel}>Категория расхода</Text>
          <View style={styles.pickerRow}>
            <TouchableOpacity
              style={[styles.pickerButton, { flex: 1, marginBottom: 0 }]}
              onPress={() => setShowCategoryPicker(true)}
            >
              <Text style={styles.pickerValue}>
                {selectedCategory
                  ? `${getCategoryIcon(selectedCategory.name)}  ${selectedCategory.name}`
                  : 'Выберите категорию'}
              </Text>
              <Text style={styles.chevron}>▾</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.addCategoryBtn}
              onPress={() => setShowAddCategoryDialog(true)}
            >
              <Text style={styles.addCategoryBtnText}>+</Text>
            </TouchableOpacity>
          </View>

          {/* Vehicle Picker */}
          <Text style={styles.inputLabel}>Автомобиль</Text>
          <TouchableOpacity
            style={styles.pickerButton}
            onPress={() => setShowVehiclePicker(true)}
          >
            <Text style={styles.pickerValue}>
              {selectedVehicle
                ? `🚗  ${selectedVehicle.name}${
                    selectedVehicle.plate ? ` • ${selectedVehicle.plate}` : ''
                  }`
                : 'Выберите автомобиль'}
            </Text>
            <Text style={styles.chevron}>▾</Text>
          </TouchableOpacity>

          {/* Amount */}
          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>Сумма (₽)</Text>
            <TextInput
              style={styles.input}
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              placeholder="0"
            />
          </View>

          {/* Liters field for fuel */}
          {isFuel && (
            <View style={styles.inputContainer}>
              <View style={styles.labelRow}>
                <Text style={styles.inputLabel}>Количество литров (л)</Text>
                {pricePerLiter && (
                  <Text style={styles.priceHint}>{pricePerLiter} ₽/л</Text>
                )}
              </View>
              <TextInput
                style={styles.input}
                value={liters}
                onChangeText={setLiters}
                keyboardType="decimal-pad"
                placeholder="Например: 45.5"
              />
            </View>
          )}

          {/* Odometer */}
          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>Пробег (км)</Text>
            <TextInput
              style={styles.input}
              value={odometer}
              onChangeText={setOdometer}
              keyboardType="number-pad"
              placeholder="0"
            />
          </View>

          {/* Date Picker */}
          <DatePickerField
            label="Дата события"
            value={selectedDate}
            onChange={setSelectedDate}
            maximumDate={new Date()}
          />

          {/* Comment */}
          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>Комментарий</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={comment}
              onChangeText={setComment}
              placeholder="АЗС, запчасти, СТО или заметка..."
              multiline
              numberOfLines={3}
            />
          </View>

          {/* Save Button */}
          <TouchableOpacity style={styles.saveButton} onPress={handleSave}>
            <Text style={styles.saveButtonText}>
              {isEditing ? 'Сохранить изменения' : 'Сохранить запись'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Category Picker Modal */}
      <Modal
        visible={showCategoryPicker}
        transparent
        animationType="slide"
        onRequestClose={() => setShowCategoryPicker(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowCategoryPicker(false)}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={styles.sheet}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.handle} />
            <Text style={styles.modalTitle}>Выберите категорию</Text>
            <ScrollView style={{ maxHeight: 360 }}>
              {categories.map((category) => {
                const isSelected = category.id === selectedCategory?.id;
                return (
                  <TouchableOpacity
                    key={category.id}
                    style={[
                      styles.modalOption,
                      isSelected && styles.modalOptionSelected,
                    ]}
                    onPress={() => {
                      setSelectedCategory(category);
                      setShowCategoryPicker(false);
                    }}
                  >
                    <Text style={styles.modalOptionText}>
                      {getCategoryIcon(category.name)}  {category.name}
                    </Text>
                    {isSelected && <Text style={styles.check}>✓</Text>}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <TouchableOpacity
              style={styles.modalClose}
              onPress={() => setShowCategoryPicker(false)}
            >
              <Text style={styles.modalCloseText}>Отмена</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Vehicle Picker Modal */}
      <VehiclePickerModal
        visible={showVehiclePicker}
        vehicles={vehicles}
        selectedVehicleId={selectedVehicle?.id}
        includeAllOption={false}
        onSelect={handleVehicleChange}
        onClose={() => setShowVehiclePicker(false)}
      />

      {/* Add Category Dialog */}
      <Modal
        visible={showAddCategoryDialog}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAddCategoryDialog(false)}
      >
        <View style={styles.dialogOverlay}>
          <View style={styles.dialogContent}>
            <Text style={styles.modalTitle}>Новая категория</Text>
            <TextInput
              style={styles.input}
              value={newCategoryName}
              onChangeText={setNewCategoryName}
              placeholder="Например: Парковка, Штрафы"
              autoFocus
            />
            <View style={styles.dialogButtons}>
              <TouchableOpacity
                style={styles.dialogButton}
                onPress={() => {
                  setNewCategoryName('');
                  setShowAddCategoryDialog(false);
                }}
              >
                <Text style={styles.dialogButtonText}>Отмена</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.dialogButton, styles.dialogButtonPrimary]}
                onPress={handleAddCategory}
              >
                <Text style={styles.dialogButtonTextPrimary}>Создать</Text>
              </TouchableOpacity>
            </View>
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 14,
    backgroundColor: COLORS.primary,
  },
  headerBtn: {
    width: 36,
    alignItems: 'center',
  },
  backButton: {
    fontSize: 24,
    color: COLORS.white,
    fontWeight: '700',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.white,
  },
  deleteButton: {
    fontSize: 20,
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
    gap: 10,
  },
  pickerButton: {
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pickerValue: {
    fontSize: 15,
    color: COLORS.text,
    fontWeight: '500',
  },
  chevron: {
    fontSize: 16,
    color: COLORS.textSecondary,
  },
  addCategoryBtn: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: COLORS.accentLight,
    borderWidth: 1,
    borderColor: COLORS.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addCategoryBtnText: {
    fontSize: 24,
    color: COLORS.accent,
    fontWeight: '600',
  },
  inputContainer: {
    marginBottom: 14,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginBottom: 6,
  },
  priceHint: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.accent,
    marginBottom: 6,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    color: COLORS.text,
  },
  textArea: {
    height: 92,
    textAlignVertical: 'top',
  },
  saveButton: {
    backgroundColor: COLORS.accent,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 10,
  },
  saveButtonText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    alignSelf: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 14,
    textAlign: 'center',
  },
  modalOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 6,
    backgroundColor: COLORS.surfaceAlt,
  },
  modalOptionSelected: {
    backgroundColor: COLORS.accentLight,
    borderWidth: 1,
    borderColor: COLORS.accent,
  },
  modalOptionText: {
    fontSize: 15,
    color: COLORS.text,
    fontWeight: '500',
  },
  check: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.accent,
  },
  modalClose: {
    marginTop: 10,
    paddingVertical: 14,
    alignItems: 'center',
    borderRadius: 12,
    backgroundColor: COLORS.background,
  },
  modalCloseText: {
    fontSize: 15,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  dialogOverlay: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  dialogContent: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 20,
  },
  dialogButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 16,
    gap: 10,
  },
  dialogButton: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
  },
  dialogButtonPrimary: {
    backgroundColor: COLORS.primary,
  },
  dialogButtonText: {
    fontSize: 15,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  dialogButtonTextPrimary: {
    fontSize: 15,
    color: COLORS.white,
    fontWeight: '600',
  },
});

export default AddExpenseScreen;
