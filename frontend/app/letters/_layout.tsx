import { Stack } from 'expo-router';
import { PRIMARY_COLOR } from '@/constants/App';

// Own stack inside the root 'letters' modal, so opening a letter pushes
// within the modal instead of on the root stack underneath it.
export default function LettersLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerStyle: { backgroundColor: PRIMARY_COLOR },
        headerTintColor: '#fff',
        headerTitleStyle: { fontWeight: 'bold' },
        headerBackButtonDisplayMode: 'minimal',
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Letters' }} />
      <Stack.Screen name="[id]" options={{ title: '' }} />
    </Stack>
  );
}
