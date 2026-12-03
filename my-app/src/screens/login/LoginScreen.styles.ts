import { StyleSheet, Dimensions } from 'react-native';
import { colors, spacing, radius, shadows } from '../../styles/theme';
import { scale, verticalScale, fontScale } from '../../styles/responsive';

const { height } = Dimensions.get('window');

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.primary,
  },
  keyboardContainer: {
    flex: 1,
  },
  scrollContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: scale(spacing.lg + spacing.md),
    minHeight: height,
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 40,
  },
  logoBackground: {
    width: scale(140),
    height: scale(140),
    borderRadius: scale(70),
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: verticalScale(spacing.lg),
    ...shadows.card,
  },
  title: {
    fontSize: fontScale(32),
    fontWeight: '800',
    color: 'white',
    marginBottom: verticalScale(spacing.sm),
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  subtitle: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.9)',
    textAlign: 'center',
    lineHeight: 22,
    fontWeight: '500',
  },
  formContainer: {
    backgroundColor: 'white',
    borderRadius: radius.xl + 5,
    padding: scale(spacing.xxl + spacing.lg),
    ...shadows.card,
    borderWidth: 1,
    borderColor: 'rgba(255, 107, 53, 0.1)',
  },
  formHeader: {
    alignItems: 'center',
    marginBottom: 30,
  },
  formTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#2C3E50',
    marginBottom: 8,
  },
  formSubtitle: {
    fontSize: 14,
    color: '#7F8C8D',
    textAlign: 'center',
    lineHeight: 20,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: scale(spacing.lg),
    paddingVertical: verticalScale(spacing.lg),
    marginBottom: verticalScale(spacing.xl),
    backgroundColor: colors.card,
    ...shadows.soft,
  },
  inputIcon: {
    width: scale(32),
    height: scale(32),
    borderRadius: scale(16),
    backgroundColor: colors.primarySoft,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: scale(spacing.md),
  },
  input: {
    flex: 1,
    fontSize: fontScale(16),
    color: '#2C3E50',
    fontWeight: '500',
  },
  inputContainerError: {
    borderColor: colors.danger,
    backgroundColor: colors.dangerSoft,
  },
  eyeIcon: {
    padding: 4,
    marginLeft: 8,
  },
  loginButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    paddingVertical: verticalScale(spacing.xl),
    alignItems: 'center',
    marginTop: verticalScale(spacing.sm + 2),
    marginBottom: verticalScale(spacing.xl),
    ...shadows.card,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: scale(spacing.md),
  },
  loginButtonDisabled: {
    backgroundColor: '#95A5A6',
    shadowOpacity: 0.1,
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  loginButtonText: {
    color: 'white',
    fontSize: fontScale(18),
    fontWeight: '700',
  },
  footer: {
    alignItems: 'center',
    marginTop: 30,
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.2)',
  },
  footerText: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.8)',
    textAlign: 'center',
    marginBottom: 4,
  },
});

export default styles;
