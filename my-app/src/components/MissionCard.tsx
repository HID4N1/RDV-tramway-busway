import React from 'react';
import { 
  View, 
  Text, 
  TouchableOpacity, 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import styles from './MissionCard.styles';
import { scale } from '../styles/responsive';
import type { Mission } from '../services/MissionsApi';
import { colors } from '../styles/theme';

interface MissionCardProps {
  mission: Mission;
  onPress: () => void;
  onStatusUpdate?: (updatedMission: Mission) => void; 
}

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

const STATUS_CONFIG: Record<string, { color: string; icon: IoniconName }> = {
  'En attente': { color: '#FF6B35', icon: 'time' },
  'En cours': { color: '#3498DB', icon: 'play-circle' },
  'Terminée': { color: '#2ECC71', icon: 'checkmark-circle' },
  'Annulée': { color: '#E74C3C', icon: 'close-circle' },
};

const parseDateSafely = (value?: string | null): Date | null => {
  if (!value) {
    return null;
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const formatTime = (dateString?: string | null): string => {
  const date = parseDateSafely(dateString);
  if (!date) {
    return '';
  }

  return date.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatDate = (dateString?: string | null): string => {
  const date = parseDateSafely(dateString);
  if (!date) {
    return '';
  }

  return date.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
  });
};

export const MissionCard: React.FC<MissionCardProps> = ({ 
  mission, 
  onPress
}) => {
  const statusConfig = STATUS_CONFIG[mission.statut] || { 
    color: '#95A5A6', 
    icon: 'help-circle' as const 
  };

  return (
    <View style={styles.cardContainer}>
      <TouchableOpacity 
        style={styles.card} 
        onPress={onPress}
        activeOpacity={0.95}
      >
        {/* Status Badge - read-only display only */}
        <View style={styles.header}>
          <View 
            style={[
              styles.statusBadge, 
              { backgroundColor: statusConfig.color }
            ]}
            accessibilityLabel={`Statut: ${mission.statut}`}
          >
            <Ionicons 
              name={statusConfig.icon} 
              size={scale(16)} 
              color="white" 
            />
            <Text style={styles.statusText}>{mission.statut}</Text>
          </View>

          {typeof mission.reservation_count === 'number' && mission.reservation_count > 0 && (
            <View style={styles.reservationBadge} accessibilityLabel="Nombre de réservations">
              <Ionicons name="people-outline" size={scale(16)} color={colors.textSecondary} />
              <Text style={styles.reservationText}>
                {mission.reservation_count} réservation{mission.reservation_count > 1 ? 's' : ''}
              </Text>
            </View>
          )}
        </View>

        {/* Mission Details */}
        <View style={styles.content}>
          {/* Date */}
          {mission.date && (
            <View style={styles.detailRow}>
              <View style={styles.iconContainer}>
                <Ionicons
                  name="calendar-outline"
                  size={scale(18)}
                  color={colors.primary}
                />
              </View>
              <Text style={styles.detailText}>
                {formatDate(mission.date)}
              </Text>
            </View>
          )}

          {/* Time */}
          {mission.startTime && mission.endTime && (
            <View style={styles.detailRow}>
              <View style={styles.iconContainer}>
                <Ionicons 
                  name="time-outline" 
                  size={scale(18)} 
                  color={colors.primary}
                />
              </View>
              <Text style={styles.detailText}>
                {formatTime(mission.startTime)} - {formatTime(mission.endTime)}
              </Text>
            </View>
          )}

          {/* Location (venue) */}
          {mission.location && (
            <View style={styles.detailRow}>
              <View style={styles.iconContainer}>
                <Ionicons 
                  name="business-outline" 
                  size={scale(18)} 
                  color={colors.primary}
                />
              </View>
              <Text style={styles.detailText} numberOfLines={1}>
                {mission.location}
              </Text>
            </View>
          )}

          {/* Meeting Point */}
          {mission.meeting_point && (
            <View style={styles.detailRow}>
              <View style={styles.iconContainer}>
                <Ionicons 
                  name="location-outline" 
                  size={scale(18)} 
                  color={colors.primary}
                />
              </View>
              <Text style={styles.detailText} numberOfLines={2}>
                {mission.meeting_point}
              </Text>
            </View>
          )}

        </View>
      </TouchableOpacity>
    </View>
  );
};

 