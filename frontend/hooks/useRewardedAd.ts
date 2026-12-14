import { useCallback, useEffect, useRef, useState } from 'react';
import { ADS_ENABLED } from '@/config/ads.config';
import { mobileAds, prepareAds } from '@/utils/ads';

type RewardedAdState = {
  /**
   * 'unsupported': this app binary has no ads (iOS, web, Expo Go).
   * 'off': it has, but they are turned off in ads.config.
   */
  status: 'unsupported' | 'off' | 'loading' | 'ready' | 'unavailable';
  /** Shows the ad when ready, tries loading again when unavailable. */
  press: () => void;
};

/**
 * One rewarded ad at a time: loads on mount, and again after each one shown.
 * @param adUnitId the real ad unit; development builds use Google's test ad instead
 * @param onReward called once per ad watched to the end, after it has closed
 */
function useNativeRewardedAd(adUnitId: string | null, onReward: () => void): RewardedAdState {
  const [sdk, setSdk] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const mountedRef = useRef(true);
  const prepare = useCallback(() => {
    setSdk('loading');
    prepareAds().then((ready) => {
      if (mountedRef.current) setSdk(ready ? 'ready' : 'unavailable');
    });
  }, []);
  useEffect(() => {
    mountedRef.current = true;
    prepare();
    return () => {
      mountedRef.current = false;
    };
  }, [prepare]);

  const { status: adStatus, earnedReward, load, show } = mobileAds!.useRewardedAd({
    adUnitId: __DEV__ || !adUnitId ? mobileAds!.TestIds.REWARDED : adUnitId,
    autoLoad: sdk === 'ready',
  });

  const onRewardRef = useRef(onReward);
  useEffect(() => {
    onRewardRef.current = onReward;
  });

  // The reward is earned while the ad still covers the screen: wait for it to close
  const rewardDue = earnedReward && adStatus !== 'showing';
  useEffect(() => {
    if (rewardDue) onRewardRef.current();
  }, [rewardDue]);

  useEffect(() => {
    if (adStatus === 'closed') load();
  }, [adStatus, load]);

  const failed = adStatus === 'no-fill' || adStatus === 'error';
  const status = sdk !== 'ready' ? sdk : adStatus === 'loaded' ? 'ready' : failed ? 'unavailable' : 'loading';

  const press = useCallback(() => {
    if (status === 'ready') show();
    else if (status === 'unavailable') {
      if (sdk === 'ready') load();
      else prepare();
    }
  }, [status, sdk, show, load, prepare]);

  return { status, press };
}

const NO_AD: RewardedAdState = { status: mobileAds ? 'off' : 'unsupported', press: () => {} };

// Whether the app has ads never changes while it runs, so neither does the hook
export const useRewardedAd: typeof useNativeRewardedAd = mobileAds && ADS_ENABLED
  ? useNativeRewardedAd
  : () => NO_AD;
