import { NativeModules, TurboModuleRegistry } from 'react-native';

type GoogleSigninModule = typeof import('@react-native-google-signin/google-signin');

// Whether this app binary contains Google Sign-In's native code. Expo Go
// doesn't, and neither does a development build made before the module was
// added; there, even importing the library crashes ("'RNGoogleSignin' could
// not be found"). Asking for the native module directly works in all of
// them, instead of guessing from which app is running. TurboModuleRegistry
// for the new architecture, NativeModules for the old one.
const hasNativeModule = TurboModuleRegistry.get('RNGoogleSignin') != null || NativeModules.RNGoogleSignin != null;

// Google Sign-In, or null when the app binary doesn't include it; screens hide
// the Google button when this is null.
export const googleSignin: GoogleSigninModule | null = hasNativeModule
  ? require('@react-native-google-signin/google-signin')
  : null;
