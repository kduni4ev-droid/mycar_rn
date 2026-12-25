import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  Modal,
  TextInput,
  Alert,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { COLORS } from '../theme/colors';
import { formatDate } from '../utils/maintenance';

interface DatePickerFieldProps {
  label: string;
  value: Date;
  onChange: (date: Date) => void;
  maximumDate?: Date;
}

export const DatePickerField: React.FC<DatePickerFieldProps> = ({
  label,
  value,
  onChange,
  maximumDate,
}) => {
  const [showNative, setShowNative] = useState(false);
  const [showWebModal, setShowWebModal] = useState(false);
  const [webText, setWebText] = useState('');

  const handleOpen = () => {
    if (Platform.OS === 'web') {
      const d = new Date(value);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      setWebText(iso);
      setShowWebModal(true);
    } else {
      setShowNative(true);
    }
  };

  const handleWebConfirm = () => {
    const parsed = new Date(`${webText.trim()}T12:00:00`);
    if (isNaN(parsed.getTime())) {
      Alert.alert('Некорректная дата', 'Введите дату в формате ГГГГ-ММ-ДД');
      return;
    }
    onChange(parsed);
    setShowWebModal(false);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <TouchableOpacity style={styles.button} onPress={handleOpen}>
        <Text style={styles.value}>📅 {formatDate(value)}</Text>
      </TouchableOpacity>

      {showNative && Platform.OS !== 'web' && (
        <DateTimePicker
          value={value}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          maximumDate={maximumDate}
          onChange={(_event, selected) => {
            setShowNative(false);
            if (selected) {
              onChange(selected);
            }
          }}
        />
      )}

      <Modal
        visible={showWebModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowWebModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.dialog}>
            <Text style={styles.dialogTitle}>{label}</Text>
            <Text style={styles.hint}>Формат: ГГГГ-ММ-ДД (например, 2026-12-25)</Text>
            <TextInput
              style={styles.input}
              value={webText}
              onChangeText={setWebText}
              placeholder="2026-12-25"
              autoFocus
            />
            <View style={styles.dialogActions}>
              <TouchableOpacity
                style={styles.btnSecondary}
                onPress={() => setShowWebModal(false)}
              >
                <Text style={styles.btnSecondaryText}>Отмена</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnPrimary} onPress={handleWebConfirm}>
                <Text style={styles.btnPrimaryText}>Применить</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 14,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginBottom: 6,
  },
  button: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  value: {
    fontSize: 15,
    color: COLORS.text,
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
    maxWidth: 360,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 20,
  },
  dialogTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 6,
  },
  hint: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginBottom: 12,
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
  dialogActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 16,
    gap: 10,
  },
  btnSecondary: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
  },
  btnSecondaryText: {
    fontSize: 15,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  btnPrimary: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: COLORS.primary,
  },
  btnPrimaryText: {
    fontSize: 15,
    color: COLORS.white,
    fontWeight: '600',
  },
});
