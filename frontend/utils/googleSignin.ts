import Constants, { ExecutionEnvironment } from 'expo-constants';

type GoogleSigninModule = typeof import('@react-native-google-signin/google-signin');

// Google Sign-In, or null in Expo Go. Expo Go doesn't contain the module's
// native code, so even importing it crashes there ("'RNGoogleSignin' could
// not be found"). It is loaded only in development and release builds, which
// include it; screens hide the Google button when this is null.
export const googleSignin: GoogleSigninModule | null =
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient
    ? null
    : require('@react-native-google-signin/google-signin');
