import * as WebBrowser from 'expo-web-browser';

/**
 * Opens a page in the in-app browser.
 *
 * By default expo-web-browser runs the Android browser in a task of its own.
 * If the user switches back to the app without closing it, the next call only
 * brings that task to the front, still showing the old page. Opening it in the
 * app's own task always loads the requested url.
 */
export function openInAppBrowser(url: string) {
  return WebBrowser.openBrowserAsync(url, { createTask: false });
}
