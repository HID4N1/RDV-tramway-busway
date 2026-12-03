import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { LoginScreen } from '../screens/login/LoginScreen';
import { MissionDetailsScreen } from '../screens/missions/MissionDetailsScreen';
import { TabNavigator } from './TabNavigator';
import { useAuth } from '../context/AuthContext';

export type RootStackParamList = {
  Login: undefined;
  MainTabs: undefined;
  MissionDetails: { missionId: number };
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export function AppNavigator() {
  const { isAuthenticated } = useAuth();

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {isAuthenticated ? (
        <>
          <Stack.Screen name="MainTabs" component={TabNavigator} />
          <Stack.Screen
            name="MissionDetails"
            component={MissionDetailsScreen}
          />
        </>
      ) : (
        <Stack.Screen name="Login" component={LoginScreen} />
      )}
    </Stack.Navigator>
  );
}
