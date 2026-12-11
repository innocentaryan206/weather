export interface LocationSettingsGuide {
  browserLabel: string;
  settingsUrl: string | null;
  steps: string[];
}

export function getLocationSettingsGuide(lang: 'en' | 'hi' = 'en'): LocationSettingsGuide {
  const isHi = lang === 'hi';

  if (typeof navigator === 'undefined') {
    return {
      browserLabel: isHi ? 'आपका ब्राउज़र' : 'your browser',
      settingsUrl: null,
      steps: isHi
        ? [
            'एड्रेस बार के पास साइट अनुमतियाँ (Site Permissions) मेनू खोलें।',
            'इस साइट के लिए Location अनुमति को Allow पर सेट करें।',
            'यहाँ वापस आएँ और "लोकेशन चालू करें" पर फिर से टैप करें।',
          ]
        : [
            'Open the site permissions menu next to the address bar.',
            'Set Location permission to Allow for this site.',
            'Return here and tap Enable Location again.',
          ],
    };
  }

  const ua = navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/i.test(ua);
  const isAndroid = /Android/i.test(ua);
  const isEdge = /Edg\//i.test(ua);
  const isFirefox = /Firefox|FxiOS/i.test(ua);
  const isSafari = /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|Edg\//i.test(ua);

  if (isIOS) {
    return {
      browserLabel: isHi ? 'iPhone / iPad सेटिंग्स' : 'iPhone / iPad Settings',
      settingsUrl: null,
      steps: isHi
        ? [
            'iPhone Settings → Privacy & Security → Location Services खोलें और सुनिश्चित करें कि यह On है।',
            'Safari Websites (या अपने ब्राउज़र) पर जाएँ और "While Using the App" चुनें।',
            'Safari में एड्रेस बार के aA / साइट सेटिंग्स आइकन पर टैप करें → Website Settings → Location → Allow चुनें।',
          ]
        : [
            'Open iPhone Settings → Privacy & Security → Location Services and ensure it is turned On.',
            'Scroll to Safari Websites (or your browser) and choose "While Using the App".',
            'In Safari, tap the aA / site settings icon in the address bar → Website Settings → Location → Allow.',
          ],
    };
  }

  if (isAndroid && !isFirefox) {
    return {
      browserLabel: isHi ? 'Chrome (Android)' : 'Chrome (Android)',
      settingsUrl: 'chrome://settings/content/location',
      steps: isHi
        ? [
            'ब्राउज़र के एड्रेस बार के बाएँ कोने में लॉक या ट्यून आइकन पर टैप करें।',
            'Permissions → Location पर टैप करें और लोकेशन एक्सेस को On (Allow) करें।',
            'सुनिश्चित करें कि फोन की Quick Settings में GPS / Location चालू है, फिर "लोकेशन चालू करें" पर टैप करें।',
          ]
        : [
            'Tap the tune or lock icon in the left corner of the browser address bar.',
            'Tap Permissions → Location and turn Location access On (Allow).',
            'Ensure your phone GPS / Location is switched on in Android Quick Settings, then tap Enable Location again.',
          ],
    };
  }

  if (isEdge) {
    return {
      browserLabel: 'Microsoft Edge',
      settingsUrl: 'edge://settings/content/location',
      steps: isHi
        ? [
            'एड्रेस बार के बाईं ओर लॉक आइकन पर क्लिक करें।',
            'इस साइट की Permissions खोलें और Location को Block से Allow पर बदलें।',
            'या नए टैब में edge://settings/content/location खोलें, इस साइट को अनुमति दें और "लोकेशन चालू करें" पर क्लिक करें।',
          ]
        : [
            'Click the lock icon on the left side of the address bar.',
            'Open Permissions for this site and change Location from Block to Allow.',
            'Alternatively paste edge://settings/content/location into a new tab, allow this site, and click Enable Location.',
          ],
    };
  }

  if (isFirefox) {
    return {
      browserLabel: 'Firefox',
      settingsUrl: 'about:preferences#privacy',
      steps: isHi
        ? [
            'एड्रेस बार के बाईं ओर शील्ड या लॉक आइकन पर क्लिक करें।',
            'Access Your Location के सामने "Blocked" स्थिति हटाएँ (× बटन पर क्लिक करें)।',
            '"लोकेशन चालू करें" पर फिर क्लिक करें और Firefox के पूछने पर Allow चुनें।',
          ]
        : [
            'Click the shield or lock icon to the left of the address bar.',
            'Clear the "Blocked" status next to Access Your Location (click the × button).',
            'Click Enable Location again and select Allow when Firefox asks.',
          ],
    };
  }

  if (isSafari) {
    return {
      browserLabel: isHi ? 'Safari (Mac)' : 'Safari (Mac)',
      settingsUrl: null,
      steps: isHi
        ? [
            'ऊपरी मेनू बार में Safari → Settings → Websites → Location खोलें।',
            'सूची में इस वेबसाइट को खोजें और अनुमति को Deny से Allow में बदलें।',
            'सुनिश्चित करें कि macOS System Settings → Privacy & Security → Location Services में Safari चालू है।',
          ]
        : [
            'In the top menu bar, open Safari → Settings → Websites → Location.',
            'Find this website in the list and change its permission from Deny to Allow.',
            'Make sure macOS System Settings → Privacy & Security → Location Services is enabled for Safari, then retry.',
          ],
    };
  }

  return {
    browserLabel: 'Chrome',
    settingsUrl: 'chrome://settings/content/location',
    steps: isHi
      ? [
          'एड्रेस बार के बाईं ओर साइट सेटिंग्स (ट्यून) या लॉक आइकन पर क्लिक करें।',
          'Location चालू करें, या Site settings पर क्लिक करके Location को Allow सेट करें।',
          'या नए टैब में chrome://settings/content/location पेस्ट करें, इस साइट को अनब्लॉक करें और "लोकेशन चालू करें" पर क्लिक करें।',
        ]
      : [
          'Click the tune (site settings) or lock icon at the left of the address bar.',
          'Turn Location On, or click Site settings → set Location to Allow.',
          'Or paste chrome://settings/content/location into a new tab, unblock this site, then click Enable Location again.',
        ],
  };
}
