import { StyleSheet } from 'react-native';
import { colors, spacing, radius, typography, shadows } from '../styles/theme';
import { scale, verticalScale, fontScale } from '../styles/responsive';

const styles = StyleSheet.create({
  cardContainer: {
    marginVertical: verticalScale(spacing.sm),
    marginHorizontal: scale(spacing.lg),
  },
  card: {
    backgroundColor: colors.card,
    borderBottomWidth: 3,
    borderBottomColor: colors.borderDark,
    borderRadius: radius.xl,
    padding: scale(spacing.xl),
    borderWidth: 1,
    borderColor: colors.borderLight,
    overflow: 'hidden',
    // Enhanced shadow for better visibility
    shadowColor: colors.shadow as any,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
  },
  header: {
    marginBottom: verticalScale(spacing.md),
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: scale(spacing.md),
    paddingVertical: verticalScale(spacing.xs + 2),
    borderRadius: radius.full,
    alignSelf: 'flex-start',
    gap: scale(6),
    ...shadows.soft,
  },
  statusText: {
    color: 'white',
    fontSize: fontScale(typography.caption),
    fontWeight: typography.weights.semibold,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  reservationBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: scale(spacing.md),
    paddingVertical: verticalScale(spacing.xs + 2),
    borderRadius: radius.full,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: scale(6),
  },
  reservationText: {
    color: colors.textSecondary,
    fontSize: fontScale(typography.caption),
    fontWeight: typography.weights.semibold,
  },
  content: {
    gap: verticalScale(spacing.md + 2),
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: scale(spacing.sm + 2),
  },
  iconContainer: {
    width: scale(32),
    height: scale(32),
    borderRadius: scale(16),
    backgroundColor: colors.primarySoft,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: scale(2),
  },
  icon: {
    marginTop: 0,
  },
  detailText: {
    flex: 1,
    fontSize: fontScale(typography.body),
    color: colors.textPrimary,
    fontWeight: typography.weights.medium,
    lineHeight: fontScale(22),
  },
  detailLabel: {
    fontSize: fontScale(typography.caption),
    color: colors.textTertiary,
    fontWeight: typography.weights.regular,
    marginBottom: verticalScale(2),
  },
});

export default styles;


