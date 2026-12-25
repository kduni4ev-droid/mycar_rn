import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { Vehicle } from '../types';
import { COLORS } from '../theme/colors';
import { formatNumber } from '../utils/maintenance';

interface VehiclePickerModalProps {
  visible: boolean;
  vehicles: Vehicle[];
  selectedVehicleId?: number | null;
  includeAllOption?: boolean;
  allOptionLabel?: string;
  title?: string;
  onSelect: (vehicle: Vehicle | null) => void;
  onClose: () => void;
}

export const VehiclePickerModal: React.FC<VehiclePickerModalProps> = ({
  visible,
  vehicles,
  selectedVehicleId,
  includeAllOption = false,
  allOptionLabel = 'Все автомобили',
  title = 'Выберите автомобиль',
  onSelect,
  onClose,
}) => {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <TouchableOpacity
        style={styles.overlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={styles.sheet}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.handle} />
          <Text style={styles.title}>{title}</Text>

          <ScrollView style={styles.list}>
            {includeAllOption && (
              <TouchableOpacity
                style={[
                  styles.option,
                  selectedVehicleId == null && styles.optionSelected,
                ]}
                onPress={() => {
                  onSelect(null);
                  onClose();
                }}
              >
                <View style={styles.optionLeft}>
                  <Text style={styles.optionIcon}>🚘</Text>
                  <View>
                    <Text style={styles.optionTitle}>{allOptionLabel}</Text>
                    <Text style={styles.optionSub}>Сводка по всему гаражу</Text>
                  </View>
                </View>
                {selectedVehicleId == null && <Text style={styles.check}>✓</Text>}
              </TouchableOpacity>
            )}

            {vehicles.map((vehicle) => {
              const isSelected = vehicle.id === selectedVehicleId;
              return (
                <TouchableOpacity
                  key={vehicle.id}
                  style={[styles.option, isSelected && styles.optionSelected]}
                  onPress={() => {
                    onSelect(vehicle);
                    onClose();
                  }}
                >
                  <View style={styles.optionLeft}>
                    <Text style={styles.optionIcon}>🚗</Text>
                    <View style={styles.optionTextWrap}>
                      <Text style={styles.optionTitle}>
                        {vehicle.name}
                        {vehicle.isDefault ? ' ★' : ''}
                      </Text>
                      <Text style={styles.optionSub}>
                        {[
                          vehicle.plate || null,
                          vehicle.year ? `${vehicle.year} г.` : null,
                          `${formatNumber(vehicle.currentMileage)} км`,
                        ]
                          .filter(Boolean)
                          .join(' • ')}
                      </Text>
                    </View>
                  </View>
                  {isSelected && <Text style={styles.check}>✓</Text>}
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <TouchableOpacity style={styles.cancelButton} onPress={onClose}>
            <Text style={styles.cancelText}>Отмена</Text>
          </TouchableOpacity>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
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
    maxHeight: '75%',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    alignSelf: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 14,
  },
  list: {
    maxHeight: 360,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginBottom: 6,
    backgroundColor: COLORS.surfaceAlt,
  },
  optionSelected: {
    backgroundColor: COLORS.accentLight,
    borderWidth: 1,
    borderColor: COLORS.accent,
  },
  optionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  optionIcon: {
    fontSize: 22,
    marginRight: 12,
  },
  optionTextWrap: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.text,
  },
  optionSub: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  check: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.accent,
    marginLeft: 8,
  },
  cancelButton: {
    marginTop: 10,
    paddingVertical: 14,
    alignItems: 'center',
    borderRadius: 12,
    backgroundColor: COLORS.background,
  },
  cancelText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
});
