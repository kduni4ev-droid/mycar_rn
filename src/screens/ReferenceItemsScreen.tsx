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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import * as db from '../services/db';
import { ExpenseCategory } from '../types';
import { COLORS } from '../theme/colors';
import { getCategoryIcon } from '../utils/maintenance';

const ReferenceItemsScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showDialog, setShowDialog] = useState(false);
  const [editingCategory, setEditingCategory] = useState<ExpenseCategory | null>(null);
  const [name, setName] = useState('');

  const loadCategories = useCallback(async () => {
    try {
      const data = await db.getAllCategories();
      setCategories(data);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadCategories();
    }, [loadCategories])
  );

  const handleAdd = useCallback(() => {
    setEditingCategory(null);
    setName('');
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

  const handleEdit = (category: ExpenseCategory) => {
    setEditingCategory(category);
    setName(category.name);
    setShowDialog(true);
  };

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert('Ошибка', 'Введите название категории');
      return;
    }

    if (editingCategory?.id) {
      await db.updateCategory(editingCategory.id, { name: trimmed });
    } else {
      await db.addCategory({ name: trimmed, isSystem: false });
    }

    setShowDialog(false);
    loadCategories();
  };

  const handleDelete = () => {
    if (!editingCategory?.id || editingCategory.isSystem) return;

    Alert.alert(
      'Удалить категорию?',
      `Удалить «${editingCategory.name}»?`,
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Удалить',
          style: 'destructive',
          onPress: async () => {
            await db.deleteCategory(editingCategory.id!);
            setShowDialog(false);
            loadCategories();
          },
        },
      ]
    );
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
        data={categories}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.categoryItem}
            onPress={() => handleEdit(item)}
          >
            <View style={styles.categoryIcon}>
              <Text style={styles.categoryIconText}>
                {getCategoryIcon(item.name)}
              </Text>
            </View>
            <View style={styles.categoryContent}>
              <Text style={styles.categoryName}>{item.name}</Text>
              <Text style={styles.categorySubtitle}>
                {item.isSystem ? 'Системная категория' : 'Пользовательская категория'}
              </Text>
            </View>
            <Text style={styles.editIcon}>✏️</Text>
          </TouchableOpacity>
        )}
      />

      <Modal
        visible={showDialog}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDialog(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.dialogContent}>
            <Text style={styles.dialogTitle}>
              {editingCategory ? 'Редактировать категорию' : 'Новая категория'}
            </Text>

            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="Название категории"
              autoFocus
            />

            <View style={styles.dialogButtons}>
              {editingCategory && !editingCategory.isSystem && (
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
                    {editingCategory ? 'Сохранить' : 'Добавить'}
                  </Text>
                </TouchableOpacity>
              </View>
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
  listContent: {
    padding: 16,
  },
  categoryItem: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  categoryIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  categoryIconText: {
    fontSize: 20,
  },
  categoryContent: {
    flex: 1,
  },
  categoryName: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
  },
  categorySubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  editIcon: {
    fontSize: 18,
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
    maxWidth: 380,
  },
  dialogTitle: {
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 16,
    textAlign: 'center',
    color: COLORS.text,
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
  dialogButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
  },
  dialogRightButtons: {
    flexDirection: 'row',
    marginLeft: 'auto',
    gap: 8,
  },
  dialogButton: {
    paddingHorizontal: 14,
    paddingVertical: 10,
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

export default ReferenceItemsScreen;
