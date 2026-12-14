// The AdMob app ID is in app.json (the react-native-google-mobile-ads plugin);
// this is the ad unit, which is a different ID: it has a "/" and not a "~".
//
// null turns ads off in release builds: the button is there, but gray. Put the
// real ad unit here only once the app is public: tapping your own real ads,
// testers included, can get the AdMob account suspended. Development builds
// always show Google's test ads.
//
// The real one: 'ca-app-pub-6201253794879056/5217220855'
export const REWARDED_COINS_AD_UNIT_ID = null;

export const ADS_ENABLED = __DEV__ || REWARDED_COINS_AD_UNIT_ID !== null;
