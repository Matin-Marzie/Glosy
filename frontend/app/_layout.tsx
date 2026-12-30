import FontAwesome from '@expo/vector-icons/FontAwesome';
import { ThemeProvider } from "expo-router/react-navigation";
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { View, ActivityIndicator } from 'react-native';
import 'react-native-reanimated';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { REMINDER_NOTIFICATION_ID, STREAK_REMINDER_NOTIFICATION_ID, getNotificationsModule } from '@/utils/notifications';

import { useColorScheme } from '@/components/useColorScheme';
import { AppProviders } from '../context/AppProviders';
import { useAuth } from '../context/AuthContext';
import { DictionaryProvider } from '../context/DictionaryContext';
import { KnownTranslationsProvider } from '../context/KnownTranslationsContext';
import { ReelsProvider } from '../context/ReelsContext';
import { PRIMARY_COLOR } from '@/constants/App';
import ServerErrorBanner from '@/components/ServerErrorBanner';
import SessionExpiredBanner from '@/components/SessionExpiredBanner';
import { useLogout } from '@/hooks/useLogout';
import { apiEvents, API_EVENTS } from '@/api/apiEvents';
import { prepareAds } from '@/utils/ads';

export {
  // Catch any errors thrown by the Layout component.
  ErrorBoundary,
} from 'expo-router';

export const unstable_settings = {
  // Ensure that reloading on `/modal` keeps a back button present.
  anchor: '(tabs)',
};

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
    ...FontAwesome.font,
  });

  // Expo Router uses Error Boundaries to catch errors in the navigation tree.
  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  {/* Render the app wrapped in the domain context providers */ }
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <AppProviders>
        <DictionaryProvider>
          <KnownTranslationsProvider>
            <ReelsProvider>
              <BottomSheetModalProvider>
                <RootLayoutNav />
              </BottomSheetModalProvider>
            </ReelsProvider>
          </KnownTranslationsProvider>
        </DictionaryProvider>
      </AppProviders>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function RootLayoutNav() {
  const colorScheme = useColorScheme();
  const { isLoading, hasCompletedOnboarding } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const { logout } = useLogout();
  const [sessionExpiredTrigger, setSessionExpiredTrigger] = useState<number | null>(null);

  // A previously-authenticated session was definitively invalidated (refresh
  // token past its absolute cap, or revoked via reuse detection). Reuse the
  // same logout() the settings screen uses - it clears tokens, resets local
  // state, and sets hasCompletedOnboarding=false, which the effect below
  // then naturally routes to /onboarding/landing. Just show a banner on top.
  useEffect(() => {
    const unsubscribe = apiEvents.on(API_EVENTS.AUTH_SESSION_EXPIRED, () => {
      logout();
      setSessionExpiredTrigger(Date.now());
    });
    return () => { unsubscribe(); };
  }, [logout]);

  
  useEffect(() => {
    if (isLoading) return;

    const inOnboardingGroup = segments[0] === 'onboarding';
    const inTabsGroup = segments[0] === '(tabs)';
    const inSettingsScreen = segments[0] === 'settings';
    const inLettersScreen = segments[0] === 'letters';
    const inVideosScreen = segments[0] === 'videos';
    const inCardReviewScreen = segments[0] === 'cardReview';
    const inModal = segments[0] === 'modal';
    const inGames = segments[0] === 'games';
    const inReelScreen = segments[0] === 'profileReel';
    const inCreatorScreen = segments[0] === 'creator';
    const inLoginOrRegister =
      segments[1] === 'login' ||
      segments[1] === 'register' ||
      segments[1] === 'verify-email' ||
      segments[1] === 'forgot-password' ||
      segments[1] === 'verify-reset-code' ||
      segments[1] === 'reset-password';

    // [2] Check: onboardingComplete? — if NO, redirect to onboarding
    if (!hasCompletedOnboarding) {
      if (!inOnboardingGroup) {
        // replace() only swaps the top screen - on logout from e.g.
        // settings/account, (tabs) and settings would stay stacked under
        // landing. Pop back to the first screen first, then replace it.
        if (router.canDismiss()) {
          router.dismissAll();
        }
        router.replace('/onboarding/landing');
      }
    } else {
      // [] Main app — allow access to app (tabs, settings, modal, games)
      // Also allow access to login/register for guest users
      if (!inTabsGroup && !inSettingsScreen && !inLettersScreen && !inVideosScreen && !inCardReviewScreen && !inModal && !inGames && !inReelScreen && !inCreatorScreen && !inLoginOrRegister) {
        router.replace('/(tabs)');
      }
    }
  }, [hasCompletedOnboarding, isLoading, segments]);

  // Ad consent is asked here, once the app is open, and not when the user
  // opens the coins sheet to watch an ad
  useEffect(() => {
    if (!isLoading && hasCompletedOnboarding) prepareAds();
  }, [isLoading, hasCompletedOnboarding]);

  // Deep-link from a tapped notification: the practice reminder opens Reels,
  // the streak reminder opens Practice, where the games are
  useEffect(() => {
    if (isLoading || !hasCompletedOnboarding) return;

    const Notifications = getNotificationsModule();
    if (!Notifications) return;

    const goToReels = (identifier: string) => {
      if (identifier === REMINDER_NOTIFICATION_ID) {
        router.push('/(tabs)/reels');
      } else if (identifier === STREAK_REMINDER_NOTIFICATION_ID) {
        router.push('/(tabs)/practice');
      }
    };

    Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) goToReels(response.notification.request.identifier);
    });

    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      goToReels(response.notification.request.identifier);
    });

    return () => subscription.remove();
  }, [isLoading, hasCompletedOnboarding, router]);

  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' }}>
        <ActivityIndicator size="large" color={PRIMARY_COLOR} />
      </View>
    );
  }

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <ServerErrorBanner />
      <SessionExpiredBanner trigger={sessionExpiredTrigger} />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        <Stack.Screen
          name="settings"
          options={{
            presentation: 'modal',
            headerShown: true,
            title: 'Settings',
            headerStyle: {
              backgroundColor: PRIMARY_COLOR,
            },
            headerTintColor: '#fff',
            headerTitleStyle: {
              fontWeight: 'bold',
            },
          }}
        />
        {/* The settings screens open on top of the settings modal: they say
            'modal' themselves, as Expo Router no longer guesses it from the
            screen below (and warns) */}
        <Stack.Screen
          name="settings/account"
          options={{
            presentation: 'modal',
            headerShown: true,
            title: 'Account',
            headerStyle: {
              backgroundColor: PRIMARY_COLOR,
            },
            headerTintColor: '#fff',
            headerTitleStyle: {
              fontWeight: 'bold',
            },
          }}
        />
        <Stack.Screen
          name="settings/notifications"
          options={{
            presentation: 'modal',
            headerShown: true,
            title: 'Notifications',
            headerStyle: {
              backgroundColor: PRIMARY_COLOR,
            },
            headerTintColor: '#fff',
            headerTitleStyle: {
              fontWeight: 'bold',
            },
          }}
        />
        <Stack.Screen
          name="settings/vibrations"
          options={{
            presentation: 'modal',
            headerShown: true,
            title: 'Sounds & Vibrations',
            headerStyle: {
              backgroundColor: PRIMARY_COLOR,
            },
            headerTintColor: '#fff',
            headerTitleStyle: {
              fontWeight: 'bold',
            },
          }}
        />
        <Stack.Screen
          name="settings/about"
          options={{
            presentation: 'modal',
            headerShown: true,
            title: 'About',
            headerStyle: {
              backgroundColor: PRIMARY_COLOR,
            },
            headerTintColor: '#fff',
            headerTitleStyle: {
              fontWeight: 'bold',
            },
          }}
        />
        {/* letters/ has its own stack (grid -> letter detail), with the headers set in letters/_layout.tsx */}
        <Stack.Screen
          name="letters"
          options={{
            presentation: 'modal',
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="videos"
          options={{
            presentation: 'modal',
            headerShown: true,
            title: 'Videos',
            headerStyle: {
              backgroundColor: PRIMARY_COLOR,
            },
            headerTintColor: '#fff',
            headerTitleStyle: {
              fontWeight: 'bold',
            },
          }}
        />
        <Stack.Screen
          name="cardReview"
          options={{
            presentation: 'modal',
            headerShown: true,
            title: 'Review',
            headerStyle: {
              backgroundColor: PRIMARY_COLOR,
            },
            headerTintColor: '#fff',
            headerTitleStyle: {
              fontWeight: 'bold',
            },
          }}
        />
        <Stack.Screen
          name="games/wordle"
          // No iOS swipe-back: it would leave the game mid-play; the game's
          // own quit button (with its confirmation) is the way out
          options={{ headerShown: false, gestureEnabled: false }}
        />
        <Stack.Screen
          name="games/wordofwonders"
          // No iOS swipe-back: it would leave the game mid-play; the game's
          // own quit button (with its confirmation) is the way out
          options={{ headerShown: false, gestureEnabled: false }}
        />
        <Stack.Screen
          name="profileReel/[id]"
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="profileReel/edit-subtitles/[id]"
          options={{
            headerShown: true,
            title: 'Edit Subtitles',
            // Only the arrow: iOS adds the previous screen's name to it
            headerBackButtonDisplayMode: 'minimal',
            headerStyle: {
              backgroundColor: PRIMARY_COLOR,
            },
            headerTintColor: '#fff',
            headerTitleStyle: {
              fontWeight: 'bold',
            },
          }}
        />
        <Stack.Screen
          name="creator/[id]"
          options={{
            headerShown: true,
            title: 'Profile',
            headerStyle: {
              backgroundColor: PRIMARY_COLOR,
            },
            headerTintColor: '#fff',
            headerTitleStyle: {
              fontWeight: 'bold',
            },
          }}
        />
        <Stack.Screen
          name="creator/[id]/reel/[reelId]"
          options={{ headerShown: false }}
        />
        <Stack.Screen name="modal" options={{ presentation: 'modal' }} />
      </Stack>
    </ThemeProvider>
  );
}
