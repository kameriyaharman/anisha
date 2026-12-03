import React, { createContext, useContext } from 'react';

// Built-in fallback strings; the live copy comes from Admin → Languages (/api/translations).
export const FALLBACK = {
  en: {
    'home.hello': 'Hello', 'home.search': 'Search services…', 'home.my_apps': 'My Applications', 'home.view_all': 'View all', 'home.special_offer': 'SPECIAL OFFER',
    'btn.apply': 'Apply Now', 'btn.continue': 'Continue', 'btn.submit': 'Submit Request', 'btn.upload': 'Upload', 'btn.login': 'Login', 'btn.get_started': 'Get Started', 'btn.contact_support': 'Contact Support',
    'nav.home': 'Home', 'nav.my_apps': 'My Apps', 'nav.alerts': 'Alerts', 'nav.support': 'Support', 'nav.profile': 'Profile', 'lang.choose': 'Choose your language',
    'app.tagline': 'All Financial & Business Services in One App',
  },
  hi: {
    'home.hello': 'नमस्ते', 'home.search': 'सेवा खोजें…', 'home.my_apps': 'मेरे आवेदन', 'home.view_all': 'सभी देखें', 'home.special_offer': 'विशेष ऑफर',
    'btn.apply': 'अभी आवेदन करें', 'btn.continue': 'आगे बढ़ें', 'btn.submit': 'अनुरोध भेजें', 'btn.upload': 'अपलोड करें', 'btn.login': 'लॉगिन', 'btn.get_started': 'शुरू करें', 'btn.contact_support': 'सहायता से संपर्क करें',
    'nav.home': 'होम', 'nav.my_apps': 'मेरे आवेदन', 'nav.alerts': 'सूचनाएं', 'nav.support': 'सहायता', 'nav.profile': 'प्रोफ़ाइल', 'lang.choose': 'भाषा चुनें',
    'app.tagline': 'सभी वित्तीय और व्यावसायिक सेवाएं एक ऐप में',
  },
  or: {
    'home.hello': 'ନମସ୍କାର', 'home.search': 'ସେବା ଖୋଜନ୍ତୁ…', 'home.my_apps': 'ମୋ ଆବେଦନ', 'home.view_all': 'ସବୁ ଦେଖନ୍ତୁ', 'home.special_offer': 'ବିଶେଷ ଅଫର',
    'btn.apply': 'ବର୍ତ୍ତମାନ ଆବେଦନ', 'btn.continue': 'ଆଗକୁ', 'btn.submit': 'ଅନୁରୋଧ ପଠାନ୍ତୁ', 'btn.upload': 'ଅପଲୋଡ', 'btn.login': 'ଲଗଇନ', 'btn.get_started': 'ଆରମ୍ଭ କରନ୍ତୁ', 'btn.contact_support': 'ସହାୟତା',
    'nav.home': 'ମୂଳ', 'nav.my_apps': 'ମୋ ଆବେଦନ', 'nav.alerts': 'ସୂଚନା', 'nav.support': 'ସହାୟତା', 'nav.profile': 'ପ୍ରୋଫାଇଲ', 'lang.choose': 'ଭାଷା ବାଛନ୍ତୁ',
    'app.tagline': 'ସମସ୍ତ ଆର୍ଥିକ ଓ ବ୍ୟବସାୟ ସେବା ଗୋଟିଏ ଆପରେ',
  },
};

export const LangCtx = createContext({ lang: 'en', t: (k) => k, setLang: () => {} });
export const useT = () => useContext(LangCtx);

export function makeT(lang, remote) {
  return (key) => (remote && remote[lang] && remote[lang][key]) || (FALLBACK[lang] && FALLBACK[lang][key]) || FALLBACK.en[key] || key;
}
