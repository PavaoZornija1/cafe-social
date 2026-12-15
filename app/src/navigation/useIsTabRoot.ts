import { useRoute } from '@react-navigation/native';
import type { Edge } from 'react-native-safe-area-context';

/** True when the screen is mounted as a bottom-tab root (hide stack-style back). */
export function useIsTabRoot(tabRouteName: string): boolean {
  const route = useRoute();
  return route.name === tabRouteName;
}

/** Tab roots already sit above the tab bar, which owns the home-indicator inset. */
export function tabScreenSafeAreaEdges(isTabRoot: boolean): Edge[] {
  return isTabRoot ? ['top'] : ['top', 'bottom'];
}
