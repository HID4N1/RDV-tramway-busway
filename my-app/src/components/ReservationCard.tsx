import React from 'react';
import {
  ActivityIndicator,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../styles/theme';
import type { Reservation } from '../types';
import type { Mission } from '../services/MissionsApi';
import styles from './ReservationCard.styles';

function getReservationColor(statut: string): string {
  switch (statut) {
    case 'Confirmée':
    case 'Terminée':
      return colors.success;
    case 'Annulée':
      return colors.danger;
    case 'En attente':
    default:
      return colors.warning;
  }
}

export type ReservationCardProps = {
  reservation: Reservation;
  mission?: Mission | null;
  onCall: (phone: string) => void;
  onValidate: (reservationId: string) => void;
  onCancel: (reservationId: string) => void;
  validatingId: string | null;
  cancellingId: string | null;
};

export function ReservationCard({
  reservation: item,
  mission,
  onCall,
  onValidate,
  onCancel,
  validatingId,
  cancellingId,
}: ReservationCardProps) {
  const iconColor = colors.textLight;
  const validaterBg = colors.success;
  const cancellerBg = colors.danger;
  const disabled = validatingId !== null || cancellingId !== null;
  const isValidating = validatingId === item.id;
  const isCancellingThis = cancellingId === item.id;
  const phoneToUse = item.clientPhone || mission?.telephone;

  const timeDisplay = mission?.timeSlot
    ? ` • ${mission.timeSlot}`
    : mission?.startTime != null && mission?.endTime != null
      ? ` • ${mission.startTime} - ${mission.endTime}`
      : item.availability
        ? ` • ${item.availability}`
        : item.heure
          ? ` • ${item.heure}`
          : '';

  return (
    <View style={styles.reservationCard}>
      <View style={styles.reservationHeader}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View
            style={[
              styles.reservationBadge,
              { backgroundColor: getReservationColor(item.statut) },
            ]}
          >
            <Text style={styles.reservationBadgeText}>{item.statut}</Text>
          </View>
        </View>
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: 8,
          }}
        >
          {phoneToUse ? (
            <TouchableOpacity
              style={styles.callButton}
              onPress={() => onCall(phoneToUse)}
              accessibilityRole="button"
              accessibilityLabel={`Appeler ${phoneToUse}`}
            >
              <Ionicons
                name="call-outline"
                size={16}
                color={colors.textLight}
              />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
      {item.statut !== 'Annulée' && item.statut !== 'Confirmée' && (
        <View style={styles.statusActionsRow}>
          <TouchableOpacity
            style={[
              styles.smallButton,
              { borderColor: validaterBg, backgroundColor: validaterBg },
            ]}
            onPress={() => onValidate(item.id)}
            disabled={disabled}
          >
            {isValidating ? (
              <ActivityIndicator size="small" color={iconColor} />
            ) : (
              <Ionicons
                name="checkmark-outline"
                size={16}
                color={iconColor}
              />
            )}
            <Text style={[styles.smallButtonText, { color: iconColor }]}>
              {isValidating ? 'Validation…' : 'Valider'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.smallButton,
              { borderColor: cancellerBg, backgroundColor: cancellerBg },
            ]}
            onPress={() => onCancel(item.id)}
            disabled={disabled}
          >
            {isCancellingThis ? (
              <ActivityIndicator size="small" color={iconColor} />
            ) : (
              <Ionicons name="close-outline" size={16} color={iconColor} />
            )}
            <Text style={[styles.smallButtonText, { color: iconColor }]}>
              {isCancellingThis ? 'Annulation…' : 'Annuler'}
            </Text>
          </TouchableOpacity>
        </View>
      )}
      <View style={styles.reservationRow}>
        <Ionicons name="person-outline" size={18} color={colors.primary} />
        <Text style={styles.reservationText}>
          {item.clientName || 'Client'} •{' '}
          {item.clientPhone || mission?.telephone || '-'}
        </Text>
      </View>
      <View style={styles.reservationRow}>
        <Ionicons name="calendar-outline" size={18} color={colors.primary} />
        <Text style={styles.reservationText}>
          {item.date}
        </Text>
      </View>
      {item.meetingPoint ? (
        <View style={styles.reservationRow}>
          <Ionicons
            name="location-outline"
            size={18}
            color={colors.primary}
          />
          <Text style={styles.reservationText}>{item.meetingPoint}</Text>
        </View>
      ) : null}
      {item.lieu ? (
        <View style={styles.reservationRow}>
          <Ionicons
            name="business-outline"
            size={18}
            color={colors.primary}
          />
          <Text style={styles.reservationText}>{item.lieu}</Text>
        </View>
      ) : null}
      {item.description ? (
        <View style={styles.reservationRow}>
          <Ionicons
            name="document-text-outline"
            size={18}
            color={colors.success}
          />
          <Text style={styles.reservationText}>{item.description}</Text>
        </View>
      ) : null}
    </View>
  );
}
