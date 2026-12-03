import React from 'react';
import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../styles/theme';
import styles from '../screens/missions/MissionDetailsScreen.styles';

type Props = {
  pending: number;
  confirmed: number;
  cancelled: number;
};

export function ReservationStatusSummary({ pending, confirmed, cancelled }: Props) {
  return (
    <View style={(styles as any).statusSummary}>
      <View
        style={[
          (styles as any).statusChip,
          (styles as any).statusChipPending,
        ]}
      >
        <Ionicons
          name="time-outline"
          size={16}
          color={colors.infoDark}
          style={(styles as any).statusIcon}
        />
        <View>
          <Text style={(styles as any).statusLabel}>En attente</Text>
          <Text
            style={[
              (styles as any).statusValue,
              (styles as any).statusValuePending,
            ]}
          >
            {pending}
          </Text>
        </View>
      </View>

      <View
        style={[
          (styles as any).statusChip,
          (styles as any).statusChipConfirmed,
        ]}
      >
        <Ionicons
          name="checkmark-circle"
          size={16}
          color={colors.successDark}
          style={(styles as any).statusIcon}
        />
        <View>
          <Text style={(styles as any).statusLabel}>Confirmées</Text>
          <Text
            style={[
              (styles as any).statusValue,
              (styles as any).statusValueConfirmed,
            ]}
          >
            {confirmed}
          </Text>
        </View>
      </View>

      <View
        style={[
          (styles as any).statusChip,
          (styles as any).statusChipClosed,
        ]}
      >
        <Ionicons
          name="close-circle"
          size={16}
          color={colors.dangerDark}
          style={(styles as any).statusIcon}
        />
        <View>
          <Text style={(styles as any).statusLabel}>Annulées</Text>
          <Text
            style={[
              (styles as any).statusValue,
              (styles as any).statusValueClosed,
            ]}
          >
            {cancelled}
          </Text>
        </View>
      </View>
    </View>
  );
}

