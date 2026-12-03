import { Dimensions, PixelRatio } from 'react-native';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Basé sur un design de référence (par ex. iPhone 11: 375x812)
const BASE_WIDTH = 375;
const BASE_HEIGHT = 812;

export const scale = (size: number) => (SCREEN_WIDTH / BASE_WIDTH) * size;
export const verticalScale = (size: number) => (SCREEN_HEIGHT / BASE_HEIGHT) * size;
export const moderateScale = (size: number, factor = 0.5) => size + (scale(size) - size) * factor;

export const fontScale = (size: number) => {
  const scaled = moderateScale(size, 0.4);
  return PixelRatio.roundToNearestPixel(scaled);
};

export default { scale, verticalScale, moderateScale, fontScale };






