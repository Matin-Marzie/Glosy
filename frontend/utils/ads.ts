import { Platform, TurboModuleRegistry } from 'react-native';
import { ADS_ENABLED } from '@/config/ads.config';

type MobileAdsModule = typeof import('react-native-google-mobile-ads');

// Google Mobile Ads, or null where there are no ads: iOS (it has no AdMob app
// yet), Expo Go and builds made before the module was added, where importing
// the library crashes. The web has its own ads.web.ts.
export const mobileAds: MobileAdsModule | null =
  Platform.OS === 'android' && TurboModuleRegistry.get('RNGoogleMobileAdsModule') != null
    ? require('react-native-google-mobile-ads')
    : null;

let preparing: Promise<boolean> | null = null;

/**
 * Asks for ad consent where the law requires it (Google decides where, and
 * remembers the answer), then starts the ads SDK.
 * @returns whether ads may be requested
 */
export const prepareAds = (): Promise<boolean> => {
  if (!preparing) {
    preparing = startAds().catch((error) => {
      console.warn('Ads could not start:', error);
      return false;
    });
    // Failed (offline, most likely): let the next call try again
    preparing.then((ready) => {
      if (!ready) preparing = null;
    });
  }
  return preparing;
};

const startAds = async () => {
  // Off: no point in asking for consent either
  if (!mobileAds || !ADS_ENABLED) return false;
  const { AdsConsent, default: MobileAds } = mobileAds;

  // An answer from an earlier launch still counts when this fails
  await AdsConsent.gatherConsent().catch((error) => console.warn('Ad consent failed:', error));

  const { canRequestAds } = await AdsConsent.getConsentInfo();
  if (!canRequestAds) return false;

  await MobileAds().initialize();
  return true;
};

/** Whether the user must be able to change their ad consent in the settings. */
export const hasAdPrivacyOptions = async (): Promise<boolean> => {
  if (!mobileAds) return false;
  const { AdsConsent, AdsConsentPrivacyOptionsRequirementStatus } = mobileAds;
  const info = await AdsConsent.getConsentInfo();
  return info.privacyOptionsRequirementStatus === AdsConsentPrivacyOptionsRequirementStatus.REQUIRED;
};

export const showAdPrivacyOptions = async (): Promise<void> => {
  await mobileAds?.AdsConsent.showPrivacyOptionsForm();
};
