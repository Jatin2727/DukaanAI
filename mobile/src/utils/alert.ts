import { Alert as RNAlert, Platform, type AlertButton } from 'react-native';

/**
 * Drop-in replacement for React Native's Alert. On Android/iOS it is the native dialog; on web
 * (where RN's Alert is a no-op) it falls back to window.confirm / window.alert so confirmation
 * buttons still work in the browser preview.
 */
export const Alert = {
  alert(title: string, message?: string, buttons?: AlertButton[]) {
    if (Platform.OS !== 'web') {
      RNAlert.alert(title, message, buttons);
      return;
    }
    const text = message ? `${title}\n\n${message}` : title;
    const action = buttons?.find((b) => b.style !== 'cancel');
    const cancel = buttons?.find((b) => b.style === 'cancel');
    if (buttons && buttons.length > 1 && action) {
      if (window.confirm(text)) action.onPress?.();
      else cancel?.onPress?.();
    } else {
      window.alert(text);
      buttons?.[0]?.onPress?.();
    }
  },
};
