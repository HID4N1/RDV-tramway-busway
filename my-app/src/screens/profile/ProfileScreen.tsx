import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Alert,
  ScrollView,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { CommonActions, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../../context/AuthContext';
import { colors } from '../../styles/theme';
import styles from './ProfileScreen.styles';
import { getMe, logoutServer, type AuthUser } from '../../services/AuthApi';
import type { RootStackParamList } from '../../navigation/AppNavigator';

const getInfoRows = (user: AuthUser | null) => {
  if (!user) return [];
  const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ');
  const rows: {
    icon:
      | 'person-outline'
      | 'at-outline'
      | 'mail-outline'
      | 'call-outline'
    label: string;
    value: string;
  }[] = [
    { icon: 'person-outline', label: 'Nom complet', value: fullName || '—' },
    { icon: 'at-outline', label: 'Identifiant', value: user.username || '—' },
    { icon: 'mail-outline', label: 'Email', value: user.email || '—' },
    { icon: 'call-outline', label: 'Téléphone', value: user.phone || '—' },
  ];
  return rows;
};

export const ProfileScreen: React.FC = () => {
  const { user, accessToken, logout } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [profileUser, setProfileUser] = useState<AuthUser | null>(user);

  // Keep the profile screen "locked" (read-only): we only display data + logout.
  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!accessToken) return;
      try {
        const me = await getMe(accessToken);
        if (!cancelled) setProfileUser(me);
      } catch {
        // Non-blocking: keep last known user info if refresh fails
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [accessToken]);

  const infoRows = useMemo(() => getInfoRows(profileUser), [profileUser]);

  const handleLogout = () => {
    Alert.alert(
      'Déconnexion',
      'Êtes-vous sûr de vouloir vous déconnecter ?',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Déconnexion',
          style: 'destructive',
          onPress: async () => {
            // Notify backend (logs activity), then clear local auth + reset navigation
            try {
              if (accessToken) await logoutServer(accessToken);
            } catch {
              // Non-blocking: still logout locally even if server call fails
            } finally {
              logout();
              navigation.dispatch(
                CommonActions.reset({
                  index: 0,
                  routes: [{ name: 'Login' }],
                })
              );
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        style={styles.content}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.header}>
          <View style={(styles as any).headerRow}>
            <View style={styles.avatarWrap}>
              {/* Photo not available in current /users/me response; keep placeholder */}
              {false ? (
                <Image source={{ uri: '' }} style={styles.avatarImage} resizeMode="cover" />
              ) : (
                <Ionicons name="person" size={28} color={colors.primary} />
              )}
            </View>

            <TouchableOpacity
              style={(styles as any).logoutIconButton}
              onPress={handleLogout}
              accessibilityLabel="Se déconnecter"
              activeOpacity={0.8}
            >
              <Ionicons name="log-out-outline" size={18} color={colors.danger} />
              <Text style={(styles as any).logoutIconText}>Déconnexion</Text>
            </TouchableOpacity>
          </View>

        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Informations</Text>
          <View style={styles.infoCard}>
            {infoRows.map((row, index) => (
              <View
                key={row.label}
                style={[styles.infoRow, index === infoRows.length - 1 && styles.infoRowLast]}
              >
                <View style={styles.infoIcon}>
                  <Ionicons name={row.icon} size={18} color={colors.primary} />
                </View>
                <View style={styles.infoContent}>
                  <Text style={styles.infoLabel}>{row.label}</Text>
                  <Text style={styles.infoValue}>{row.value}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* Logout moved to top-right icon in header */}
      </ScrollView>
    </SafeAreaView>
  );
};
