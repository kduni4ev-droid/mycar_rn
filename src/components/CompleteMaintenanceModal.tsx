import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Switch,
  Alert,
  ScrollView,
} from 'react-native';
import { MaintenanceSetting } from '../types';
import { COLORS } from '../theme/colors';
import { DatePickerField } from './DatePickerField';
import { parseNumericInput } from '../utils/maintenance';
import * as db from '../services/db';

interface CompleteMaintenanceModalProps {
  visible: boolean;
  setting: MaintenanceSetting | null;
  defaultOdometer: number;
  onClose: () => void;
  onCompleted: () => void;
}

export const CompleteMaintenanceModal: React.FC<CompleteMaintenanceModalProps> = ({
  visible,
  setting,
  defaultOdometer,
  onClose,
  onCompleted,
}) => {
  const [odometer, setOdometer] = useState('');
  const [date, setDate] = useState(new Date());
  const [addExpense, setAddExpense] = useState(true);
  const [amount, setAmount] = useState('');
  const [comment, setComment] = useState('');

  useEffect(() => {
    if (visible && setting) {
      setOdometer(defaultOdometer > 0 ? String(defaultOdometer) : String(setting.lastChangedOdometer || 0));
      setDate(new Date());
      setAddExpense(true);
      setAmount('');
      setComment('');
    }
  }, [visible, setting, defaultOdometer]);

  const handleConfirm = async () => {
    if (!setting?.id) return;

    const parsedOdo = parseInt(odometer.replace(/\s+/g, ''), 10);
    if (isNaN(parsedOdo) || parsedOdo < 0) {
      Alert.alert('Ошибка', 'Укажите корректный пробег');
      return;
    }

    let parsedAmount: number | undefined;
    if (addExpense && amount.trim()) {
      const val = parseNumericInput(amount);
      if (isNaN(val) || val < 0) {
        Alert.alert('Ошибка', 'Укажите корректную сумму расхода');
        return;
      }
      parsedAmount = val;
    }

    await db.completeMaintenanceRule(setting.id, {
      odometer: parsedOdo,
      date,
      addExpense: addExpense && !!parsedAmount && parsedAmount > 0,
      amount: parsedAmount,
      comment: comment.trim() || null,
    });

    onCompleted();
    onClose();
  };

  if (!setting) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.dialog}>
          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={styles.title}>Отметить выполнение</Text>
            <Text style={styles.subtitle}>{setting.title}</Text>

            <View style={styles.field}>
              <Text style={styles.label}>Пробег при замене (км)</Text>
              <TextInput
                style={styles.input}
                value={odometer}
                onChangeText={setOdometer}
                keyboardType="number-pad"
                placeholder="Например: 85000"
              />
            </View>

            <DatePickerField
              label="Дата выполнения"
              value={date}
              onChange={setDate}
              maximumDate={new Date()}
            />

            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Записать в историю расходов</Text>
              <Switch
                value={addExpense}
                onValueChange={setAddExpense}
                trackColor={{ false: COLORS.border, true: COLORS.accent }}
              />
            </View>

            {addExpense && (
              <>
                <View style={styles.field}>
                  <Text style={styles.label}>Стоимость работ / запчастей (₽)</Text>
                  <TextInput
                    style={styles.input}
                    value={amount}
                    onChangeText={setAmount}
                    keyboardType="decimal-pad"
                    placeholder="Необязательно, например: 5500"
                  />
                </View>

                <View style={styles.field}>
                  <Text style={styles.label}>Комментарий (масло, бренд, СТО)</Text>
                  <TextInput
                    style={styles.input}
                    value={comment}
                    onChangeText={setComment}
                    placeholder="Например: Shell 5W-40 + фильтр Mann"
                  />
                </View>
              </>
            )}

            <View style={styles.actions}>
              <TouchableOpacity style={styles.btnSecondary} onPress={onClose}>
                <Text style={styles.btnSecondaryText}>Отмена</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnPrimary} onPress={handleConfirm}>
                <Text style={styles.btnPrimaryText}>Выполнено ✓</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  dialog: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '85%',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 20,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.accent,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 16,
  },
  field: {
    marginBottom: 14,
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
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    paddingVertical: 4,
  },
  switchLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
    flex: 1,
    marginRight: 10,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 8,
    gap: 10,
  },
  btnSecondary: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 10,
  },
  btnSecondaryText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  btnPrimary: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: COLORS.success,
  },
  btnPrimaryText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.white,
  },
});
