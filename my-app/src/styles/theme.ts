export const colors = {
    primary: '#FF6B35',
    primaryDark: '#E55A2B',
    primaryLight: '#FF8C5A',
    primarySoft: '#FFF5F0',
    primaryGradient: ['#FF6B35', '#FF8C5A'],
    
    success: '#2ECC71',
    successLight: '#52E896',
    successDark: '#27AE60',
    successSoft: '#E8F8F0',
    
    danger: '#E74C3C',
    dangerLight: '#EC7063',
    dangerDark: '#C0392B',
    dangerSoft: '#FADBD8',
    
    warning: '#FFA502',
    warningLight: '#FFB633',
    warningDark: '#E8940E',
    warningSoft: '#FFF3E0',
    
    info: '#3498DB',
    infoLight: '#5DADE2',
    infoDark: '#2980B9',
    infoSoft: '#EBF5FB',
    
    textPrimary: '#1A1A1A',
    textSecondary: '#6B7280',
    textTertiary: '#9CA3AF',
    textLight: '#FFFFFF',
    
    border: '#E5E7EB',
    borderLight: '#F3F4F6',
    borderDark: '#D1D5DB',
    
    card: '#FFFFFF',
    cardElevated: '#FFFFFF',
    
    background: '#F9FAFB',
    backgroundSecondary: '#F3F4F6',
    
    overlay: 'rgba(0, 0, 0, 0.5)',
    overlayLight: 'rgba(0, 0, 0, 0.3)',
    
    shadow: '#000',
    
    // Status colors
    statusPending: '#FF8C00',
    statusCompleted: '#2ECC71',
    statusCancelled: '#E74C3C',
    statusInProgress: '#3498DB',
  };
  
  export const spacing = {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    xxl: 24,
    xxxl: 32,
  };
  
  export const radius = {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    xxl: 24,
    full: 999,
  };
  
  export const typography = {
    h1: 32,
    h2: 24,
    h3: 20,
    title: 20,
    subtitle: 16,
    body: 14,
    caption: 12,
    tiny: 10,
    
    weights: {
      light: '300' as const,
      regular: '400' as const,
      medium: '500' as const,
      semibold: '600' as const,
      bold: '700' as const,
      extrabold: '800' as const,
    },
  };
  
  export const shadows = {
    card: {
      shadowColor: colors.shadow as any,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.1,
      shadowRadius: 12,
      elevation: 6,
    },
    cardLarge: {
      shadowColor: colors.shadow as any,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.15,
      shadowRadius: 24,
      elevation: 12,
    },
    soft: {
      shadowColor: colors.shadow as any,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.08,
      shadowRadius: 8,
      elevation: 3,
    },
    button: {
      shadowColor: colors.shadow as any,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.2,
      shadowRadius: 8,
      elevation: 4,
    },
  };
  
  export const gradients = {
    primary: ['#FF6B35', '#FF8C5A'],
    primaryVertical: ['#FF6B35', '#FF8C5A'],
    success: ['#2ECC71', '#52E896'],
    danger: ['#E74C3C', '#EC7063'],
    overlay: ['rgba(0,0,0,0)', 'rgba(0,0,0,0.7)'],
  };
  
  export const theme = { 
    colors, 
    spacing, 
    radius, 
    typography, 
    shadows, 
    gradients 
  };
  
  export default theme;
  
  
  
  
  
  
  