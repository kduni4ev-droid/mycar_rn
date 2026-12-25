import React, { useState, useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createDrawerNavigator } from '@react-navigation/drawer';
import { StatusBar } from 'expo-status-bar';
import * as db from './src/services/db';
import { COLORS } from './src/theme/colors';
import MainScreen from './src/screens/MainScreen';
import AddExpenseScreen from './src/screens/AddExpenseScreen';
import VehicleManagementScreen from './src/screens/VehicleManagementScreen';
import AnalyticsScreen from './src/screens/AnalyticsScreen';
import MaintenanceSettingsScreen from './src/screens/MaintenanceSettingsScreen';
import ReferenceItemsScreen from './src/screens/ReferenceItemsScreen';

const Stack = createNativeStackNavigator();
const Drawer = createDrawerNavigator();

function DrawerNavigator() {
  return (
    <Drawer.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: COLORS.primary },
        headerTintColor: COLORS.white,
        headerTitleStyle: { fontWeight: '700' },
        drawerStyle: { backgroundColor: COLORS.surface },
        drawerActiveTintColor: COLORS.accent,
        drawerActiveBackgroundColor: COLORS.accentLight,
        drawerInactiveTintColor: COLORS.textSecondary,
        drawerLabelStyle: { fontSize: 15, fontWeight: '600' },
      }}
    >
      <Drawer.Screen
        name="Main"
        component={MainScreen}
        options={{ title: 'Мой гараж' }}
      />
      <Drawer.Screen
        name="MaintenanceSettings"
        component={MaintenanceSettingsScreen}
        options={{ title: 'Регламенты ТО' }}
      />
      <Drawer.Screen
        name="Analytics"
        component={AnalyticsScreen}
        options={{ title: 'Аналитика расходов' }}
      />
      <Drawer.Screen
        name="VehicleManagement"
        component={VehicleManagementScreen}
        options={{ title: 'Мои автомобили' }}
      />
      <Drawer.Screen
        name="ReferenceItems"
        component={ReferenceItemsScreen}
        options={{ title: 'Категории расходов' }}
      />
    </Drawer.Navigator>
  );
}

export default function App() {
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const init = async () => {
      await db.initDatabase();
      setIsReady(true);
    };
    init();
  }, []);

  if (!isReady) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: COLORS.background,
        }}
      >
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <NavigationContainer>
          <Stack.Navigator
            initialRouteName="Drawer"
            screenOptions={{
              headerShown: false,
            }}
          >
            <Stack.Screen name="Drawer" component={DrawerNavigator} />
            <Stack.Screen name="AddExpense" component={AddExpenseScreen} />
          </Stack.Navigator>
        </NavigationContainer>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
