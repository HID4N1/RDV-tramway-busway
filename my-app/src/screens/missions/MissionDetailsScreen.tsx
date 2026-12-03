import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { colors } from '../../styles/theme';
import type { RootStackParamList } from '../../navigation/AppNavigator';
import type { Mission } from '../../services/MissionsApi';
import type { Reservation } from '../../types';
import { getMission } from '../../services/MissionsApi';
import {
  getReservationsByMission,
  updateReservationStatus,
  updateReservationSupport,
} from '../../services/ReservationApi';
import { useAuth } from '../../context/AuthContext';
import { ReservationCard } from '../../components/ReservationCard';
import { ReservationStatusSummary } from '../../components/ReservationStatusSummary';
import { CancelReservationModal } from '../../components/CancelReservationModal';
import { ReceiptScanner } from '../../components/ReceiptScanner';
import styles from './MissionDetailsScreen.styles';

type MissionDetailsRouteProp = RouteProp<RootStackParamList, 'MissionDetails'>;
type MissionDetailsNavProp = NativeStackNavigationProp<
  RootStackParamList,
  'MissionDetails'
>;

export function MissionDetailsScreen() {
  const navigation = useNavigation<MissionDetailsNavProp>();
  const route = useRoute<MissionDetailsRouteProp>();
  const { accessToken } = useAuth();

  const rawMissionId = route.params?.missionId;
  const missionId = Number.isFinite(Number(rawMissionId))
    ? Number(rawMissionId)
    : Number.NaN;

  const [mission, setMission] = useState<Mission | null>(null);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [validatingId, setValidatingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelModalVisible, setCancelModalVisible] = useState(false);
  const [reservationIdToCancel, setReservationIdToCancel] = useState<string | null>(null);
  const [scannerVisible, setScannerVisible] = useState(false);
  const [reservationIdToConfirm, setReservationIdToConfirm] = useState<string | null>(null);
  const [isConfirmingReservation, setIsConfirmingReservation] = useState(false);

  const loadMissionAndReservations = useCallback(async () => {
    if (!accessToken || !Number.isFinite(missionId)) {
      setError('Identifiant de mission invalide.');
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const missionData = await getMission(missionId, accessToken);
      setMission(missionData ?? null);
      try {
        const reservationsList = await getReservationsByMission(
          missionId,
          accessToken
        );
        setReservations(Array.isArray(reservationsList) ? reservationsList : []);
      } catch (_resErr) {
        setReservations([]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erreur lors du chargement.');
    } finally {
      setIsLoading(false);
    }
  }, [accessToken, missionId]);

  useEffect(() => {
    loadMissionAndReservations();
  }, [loadMissionAndReservations]);

  const handleCallNumber = useCallback((phone: string) => {
    const url = phone.startsWith('+') ? `tel:${phone}` : `tel:${phone}`;
    Linking.openURL(url).catch(() => {});
  }, []);

  // When clicking "Valider" on a reservation, open the receipt scanner first
  const handleValidateAndNavigate = useCallback(
    (reservationId: string) => {
      setReservationIdToConfirm(reservationId);
      setScannerVisible(true);
    },
    []
  );

  const handleRequestCancel = useCallback((reservationId: string) => {
    setReservationIdToCancel(reservationId);
    setCancelModalVisible(true);
  }, []);

  const handleCloseCancelModal = useCallback(() => {
    setCancelModalVisible(false);
    setReservationIdToCancel(null);
  }, []);

  const handleConfirmCancel = useCallback(
    async (reason: string) => {
      if (!accessToken || !reservationIdToCancel) return;
      setCancellingId(reservationIdToCancel);
      try {
        await updateReservationStatus(
          reservationIdToCancel,
          'Annulée',
          accessToken,
          reason
        );
        await loadMissionAndReservations();
      } catch (_e) {
        // Optionally show toast
      } finally {
        setCancellingId(null);
        setReservationIdToCancel(null);
        setCancelModalVisible(false);
      }
    },
    [accessToken, reservationIdToCancel, loadMissionAndReservations]
  );

  const handleCloseScanner = useCallback(() => {
    setScannerVisible(false);
    setReservationIdToConfirm(null);
  }, []);

  const handleReceiptScanned = useCallback(
    async (data: { numeroSupport: string; total?: number; imageUri?: string }) => {
      if (!accessToken || !reservationIdToConfirm) return;

      setValidatingId(reservationIdToConfirm);
      setIsConfirmingReservation(true);
      try {
        // First, update numero_support, total and ticket image on the reservation
        await updateReservationSupport(
          reservationIdToConfirm,
          {
            numeroSupport: data.numeroSupport,
            total: data.total,
            ticketImageUri: data.imageUri,
          },
          accessToken
        );

        // Then mark the reservation as confirmed
        await updateReservationStatus(
          reservationIdToConfirm,
          'Confirmée',
          accessToken,
          undefined
        );
        await loadMissionAndReservations();
        setScannerVisible(false);
        setReservationIdToConfirm(null);
      } catch (_e) {
        // Optionally show toast or error message
      } finally {
        setIsConfirmingReservation(false);
        setValidatingId(null);
      }
    },
    [accessToken, reservationIdToConfirm, loadMissionAndReservations]
  );

  const renderReservationCard = useCallback(
    ({ item }: { item: Reservation }) => (
      <ReservationCard
        reservation={item}
        mission={mission}
        onCall={handleCallNumber}
        onValidate={handleValidateAndNavigate}
        onCancel={handleRequestCancel}
        validatingId={validatingId}
        cancellingId={cancellingId}
      />
    ),
    [
      mission,
      validatingId,
      cancellingId,
      handleCallNumber,
      handleValidateAndNavigate,
      handleRequestCancel,
    ]
  );

  const title =
    mission && mission.id != null
      ? `Mission #${mission.id}`
      : `Mission #${Number.isFinite(missionId) ? missionId : ''}`;

  const reservationStatusCounts = useMemo(
    () =>
      reservations.reduce(
        (acc, reservation) => {
          // 3 groupes pour les réservations : en attente, confirmées (inclut terminées), annulées
          if (reservation.statut === 'En attente') {
            acc.pending += 1;
          } else if (reservation.statut === 'Confirmée' || reservation.statut === 'Terminée') {
            acc.confirmed += 1;
          } else if (reservation.statut === 'Annulée') {
            acc.cancelled += 1;
          }
          return acc;
        },
        { pending: 0, confirmed: 0, cancelled: 0 }
      ),
    [reservations]
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
          accessibilityLabel="Retour"
        >
          <Ionicons name="chevron-back" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {title}
        </Text>
        <View style={styles.headerRightSpacer} />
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
        <>
          <ReservationStatusSummary
            pending={reservationStatusCounts.pending}
            confirmed={reservationStatusCounts.confirmed}
            cancelled={reservationStatusCounts.cancelled}
          />

          <View style={styles.contentWrap}>
            <Text style={styles.sectionTitle}>Réservations</Text>
            <FlatList
              style={styles.reservationsList}
              data={reservations}
              keyExtractor={(item) => item.id}
              renderItem={renderReservationCard}
              contentContainerStyle={
                reservations.length === 0 ? styles.center : styles.listContainer
              }
              ListEmptyComponent={
                <Text style={styles.helperText}>
                  Aucune réservation pour cette mission.
                </Text>
              }
            />
          </View>

          <CancelReservationModal
            visible={cancelModalVisible}
            isSubmitting={cancellingId != null}
            onClose={handleCloseCancelModal}
            onConfirm={handleConfirmCancel}
          />

          <ReceiptScanner
            isVisible={scannerVisible}
            onClose={handleCloseScanner}
            onReceiptScanned={handleReceiptScanned}
            isConfirming={isConfirmingReservation}
          />
        </>
      )}
    </SafeAreaView>
  );
}
