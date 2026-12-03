import { StyleSheet } from 'react-native';
import { colors, radius, shadows } from '../styles/theme';

const styles = StyleSheet.create({
  reservationCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: 16,
    marginBottom: 12,
    ...shadows.soft,
  },
  reservationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  reservationNumber: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  callButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.success,
    borderWidth: 1,
    borderColor: colors.successDark,
  },
  reservationBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  reservationBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textLight,
  },
  statusActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    marginBottom: 12,
  },
  smallButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.sm,
    borderWidth: 1,
  },
  smallButtonText: {
    fontSize: 13,
    fontWeight: '600',
  },
  reservationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  reservationText: {
    flex: 1,
    fontSize: 14,
    color: colors.textPrimary,
  },
});

export default styles;
