import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';
import { useColorScheme } from '@/components/useColorScheme';

type NamedStyles<T> = { [K in keyof T]: ViewStyle | TextStyle | ImageStyle };
type Pick = (light: string, dark: string) => string;

/**
 * Styles with a light and a dark version, both created once. `t(light, dark)`
 * picks the color:
 *
 *   const useStyles = createThemedStyles((t) => ({
 *       title: { color: t('#333', DARK_COLORS.text) },
 *   }));
 *   // in the component
 *   const styles = useStyles();
 */
export const createThemedStyles = <T extends NamedStyles<T>>(create: (t: Pick) => T & NamedStyles<any>): (() => T) => {
  const light = StyleSheet.create(create((lightColor) => lightColor)) as T;
  const dark = StyleSheet.create(create((_lightColor, darkColor) => darkColor)) as T;
  return () => (useColorScheme() === 'dark' ? dark : light);
};
