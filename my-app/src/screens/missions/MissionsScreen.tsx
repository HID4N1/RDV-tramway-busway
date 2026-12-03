import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { MissionCard } from '../../components/MissionCard';
import { getAgentMissions, type Mission } from '../../services/MissionsApi';
import { colors } from '../../styles/theme';
import type { RootStackParamList } from '../../navigation/AppNavigator';
import styles from './MissionsScreen.styles';

function toLocalYmd(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function capitalizeFirst(s: string): string {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function formatHeaderDate(d: Date): string {
  const day = String(d.getDate()).padStart(2, '0');
  const weekday = capitalizeFirst(
    d.toLocaleDateString('fr-FR', { weekday: 'long' })
  );
  const year = d.getFullYear();
  return `${day} ${weekday} ${year}`;
}

function missionIsToday(mission: Mission): boolean {
  const parsed = new Date(mission.date);
  if (Number.isNaN(parsed.getTime())) return false;
  return toLocalYmd(parsed) === toLocalYmd(new Date());
}

export function MissionsScreen() {
  const { accessToken } = useAuth();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [missions, setMissions] = useState<Mission[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadMissions = useCallback(
    async ({ mode }: { mode: 'initial' | 'refresh' } = { mode: 'initial' }) => {
      if (!accessToken) return;
      if (mode === 'refresh') setIsRefreshing(true);
      else setIsLoading(true);

      setError(null);
      try {
        const res = await getAgentMissions(accessToken);
        setMissions(res.missions ?? []);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Erreur lors du chargement des missions.');
      } finally {
        if (mode === 'refresh') setIsRefreshing(false);
        else setIsLoading(false);
      }
    },
    [accessToken]
  );

  useEffect(() => {
    loadMissions({ mode: 'initial' });
  }, [loadMissions]);

  useFocusEffect(
    useCallback(() => {
      // Refresh missions whenever this screen gains focus
      loadMissions({ mode: 'refresh' });
    }, [loadMissions])
  );

  const todayMissions = useMemo(() => missions.filter(missionIsToday), [missions]);

  const statusCounts = useMemo(
    () =>
      todayMissions.reduce(
        (acc, mission) => {
          // Regroupe toutes les missions non terminées / non annulées
          if (mission.statut === 'En attente' || mission.statut === 'En cours') {
            acc.actives += 1;
          } else if (mission.statut === 'Terminée' || mission.statut === 'Annulée') {
            acc.closed += 1;
          }
          return acc;
        },
        { actives: 0, closed: 0 }
      ),
    [todayMissions]
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={(styles as any).headerRow}>
        <View style={(styles as any).headerLeft}>
          <Text style={styles.heading}>MISSIONS</Text>
          <Text style={styles.dateText}>{formatHeaderDate(new Date())}</Text>
        </View>
        <TouchableOpacity
          style={(styles as any).refreshButton}
          onPress={() => loadMissions({ mode: 'refresh' })}
          accessibilityLabel="Rafraîchir"
        >
          <Ionicons
            name="refresh"
            size={18}
            color={colors.primary}
          />
        </TouchableOpacity>
      </View>

      <View style={styles.statusSummary}>
        <View style={[styles.statusChip, styles.statusChipActive]}>
          <Text style={styles.statusLabel}>En cours</Text>
          <Text style={[styles.statusValue, styles.statusValueActive]}>
            {statusCounts.actives}
          </Text>
        </View>

        <View style={[styles.statusChip, styles.statusChipClosed]}>
          <Text style={styles.statusLabel}>Confirmées</Text>
          <Text style={[styles.statusValue, styles.statusValueClosed]}>
            {statusCounts.closed}
          </Text>
        </View>
      </View>

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.helperText}>Chargement…</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : (
        <FlatList
          contentContainerStyle={
            todayMissions.length === 0 ? styles.emptyContainer : styles.listContainer
          }
          data={todayMissions}
          keyExtractor={(item) => item.id}
          refreshing={isRefreshing}
          onRefresh={() => loadMissions({ mode: 'refresh' })}
          renderItem={({ item }) => (
            <MissionCard
              mission={item}
              onPress={() =>
                navigation.navigate('MissionDetails', {
                  missionId: Number(item.id),
                })
              }
            />
          )}
          ListEmptyComponent={
            <Text style={styles.helperText}>
              Aucune mission pour aujourd’hui ({toLocalYmd(new Date())}).
            </Text>
          }
        />
      )}
    </SafeAreaView>
  );
}
