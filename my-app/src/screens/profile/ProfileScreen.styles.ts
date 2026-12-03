import { StyleSheet } from 'react-native';
import { colors, spacing, radius, shadows, typography } from '../../styles/theme';
import { scale, verticalScale, fontScale } from '../../styles/responsive';

export default StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: scale(spacing.xl),
    paddingBottom: verticalScale(48),
  },
  header: {
    paddingTop: verticalScale(spacing.xxl),
    paddingBottom: verticalScale(spacing.xxxl),
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  avatarWrap: {
    width: scale(56),
    height: scale(56),
    borderRadius: scale(28),
    backgroundColor: colors.primarySoft,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: colors.primary,
    overflow: 'hidden',
    ...shadows.soft,
  },
  logoutIconButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: scale(12),
    height: scale(44),
    borderRadius: scale(12),
    backgroundColor: colors.dangerSoft,
    borderWidth: 2,
    borderColor: colors.danger,
    gap: scale(8),
  },
  logoutIconText: {
    fontSize: fontScale(13),
    fontWeight: typography.weights.semibold,
    color: colors.danger,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  name: {
    fontSize: fontScale(typography.h2),
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
    textAlign: 'left',
    marginTop: verticalScale(spacing.lg),
  },
  section: {
    marginBottom: verticalScale(spacing.xxl),
  },
  sectionTitle: {
    fontSize: fontScale(typography.subtitle),
    fontWeight: typography.weights.semibold,
    color: colors.textPrimary,
    marginBottom: verticalScale(spacing.md),
  },
  infoCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    paddingVertical: verticalScale(spacing.sm),
    paddingHorizontal: scale(spacing.lg),
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...shadows.soft,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: verticalScale(spacing.md),
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  infoRowLast: {
    borderBottomWidth: 0,
  },
  infoIcon: {
    width: scale(36),
    height: scale(36),
    borderRadius: scale(18),
    backgroundColor: colors.primarySoft,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: scale(spacing.md),
  },
  infoContent: {
    flex: 1,
  },
  infoLabel: {
    fontSize: fontScale(typography.caption),
    color: colors.textTertiary,
    marginBottom: 2,
  },
  infoValue: {
    fontSize: fontScale(typography.body),
    fontWeight: typography.weights.semibold,
    color: colors.textPrimary,
  },
});
