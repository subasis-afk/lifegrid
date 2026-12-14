/*
 * LIFEGRID UI localisation module (no network requests).
 * Translates primary navigation, headings, map controls, and essential labels
 * across English, Hindi, Odia, and Bengali while keeping English fallback.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LifegridI18n = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STORAGE_KEY = 'lifegrid-ui-lang';

  const TRANSLATIONS = {
    en: {
      nav_overview: 'Overview',
      nav_world: 'World situation',
      nav_help: 'Find help',
      nav_pack: 'Safety pack',
      nav_guide: 'Guide',
      nav_community: 'Community',
      nav_response: 'Response desk',
      nav_trust: 'Trust & safety',
      hero_eyebrow: 'A SHARED RESOURCE FOR A CONNECTED WORLD',
      hero_lead: "Understand what's happening. Find essential services. Connect with people and organisations working to help.",
      hero_search_ph: 'Search places, services or information...',
      hero_explore: 'Explore',
      world_kicker: '01 / WORLD SITUATION',
      world_heading: 'See the bigger picture.',
      help_kicker: '02 / FIND HELP',
      help_heading: 'Support starts with discovery.',
      use_my_location: '⌖ Use my location',
      filter_all: 'All services',
      filter_health: 'Health',
      filter_food: 'Food',
      filter_shelter: 'Shelter',
      filter_water: 'Water',
      filter_support: 'Community support',
      pack_kicker: 'SAFETY PACK',
      pack_heading: 'Your plan, ready when the network isn’t.',
      guide_kicker: '03 / GLOBAL INFORMATION GUIDE',
      community_kicker: '04 / COMMUNITY CONNECT',
      community_heading: 'Progress happens together.',
      trust_kicker: '05 / TRUST CENTRE',
      rumour_kicker: 'VERIFY BEFORE YOU FORWARD',
      rumour_heading: 'Fact-checks & claim clarifications.',
      family_kicker: 'PRIVACY-SAFE REUNIFICATION',
      family_heading: '“I Am Safe” short-code check-in.'
    },
    hi: {
      nav_overview: 'अवलोकन',
      nav_world: 'विश्व स्थिति',
      nav_help: 'सहायता खोजें',
      nav_pack: 'सुरक्षा पैक',
      nav_guide: 'सहायक',
      nav_community: 'समुदाय',
      nav_response: 'रिपोर्ट डेस्क',
      nav_trust: 'विश्वास व सुरक्षा',
      hero_eyebrow: 'एक जुड़े हुए विश्व के लिए साझा संसाधन',
      hero_lead: 'स्थिति को समझें। आवश्यक सेवाएं खोजें। मदद करने वाले लोगों और संगठनों से जुड़ें।',
      hero_search_ph: 'स्थान, सेवाएं या जानकारी खोजें...',
      hero_explore: 'खोजें',
      world_kicker: '01 / विश्व स्थिति',
      world_heading: 'पूरी स्थिति एक नज़र में देखें।',
      help_kicker: '02 / सहायता खोजें',
      help_heading: 'सहायता सही जानकारी से शुरू होती है।',
      use_my_location: '⌖ मेरा स्थान उपयोग करें',
      filter_all: 'सभी सेवाएं',
      filter_health: 'स्वास्थ्य',
      filter_food: 'भोजन',
      filter_shelter: 'आश्रय',
      filter_water: 'पेयजल',
      filter_support: 'सामुदायिक सहायता',
      pack_kicker: 'सुरक्षा पैक',
      pack_heading: 'इंटरनेट न होने पर भी आपकी सुरक्षा योजना तैयार।',
      guide_kicker: '03 / वैश्विक जानकारी मार्गदर्शक',
      community_kicker: '04 / सामुदायिक संपर्क',
      community_heading: 'एक साथ मिलकर मदद संभव है।',
      trust_kicker: '05 / ट्रस्ट सेंटर',
      rumour_kicker: 'आगे भेजने से पहले जांचें',
      rumour_heading: 'तथ्य-जांच और स्पष्टीकरण।',
      family_kicker: 'गोपनीयता-सुरक्षित संपर्क',
      family_heading: '“मैं सुरक्षित हूँ” शॉर्ट-कोड चेक-इन।'
    },
    or: {
      nav_overview: 'ସାରାଂଶ',
      nav_world: 'ବିଶ୍ୱ ସ୍ଥିତି',
      nav_help: 'ସହାୟତା ଖୋଜନ୍ତୁ',
      nav_pack: 'ସୁରକ୍ଷା ପ୍ୟାକ୍',
      nav_guide: 'ମାର୍ଗଦର୍ଶକ',
      nav_community: 'ସମ୍ପ୍ରଦାୟ',
      nav_response: 'ରିପୋର୍ଟ ଡେସ୍କ',
      nav_trust: 'ବିଶ୍ୱାସ ଓ ସୁରକ୍ଷା',
      hero_eyebrow: 'ଏକ ସଂଯୁକ୍ତ ବିଶ୍ୱ ପାଇଁ ସାଧାରଣ ସମ୍ବଳ',
      hero_lead: 'ପରିସ୍ଥିତି ବୁଝନ୍ତୁ। ଅତ୍ୟାବଶ୍ୟକ ସେବା ଖୋଜନ୍ତୁ। ସାହାଯ୍ୟ କରୁଥିବା ଲୋକ ଏବଂ ସଂସ୍ଥା ସହ ଯୋଡ଼ି ହୁଅନ୍ତୁ।',
      hero_search_ph: 'ସ୍ଥାନ, ସେବା କିମ୍ବା ସୂଚନା ଖୋଜନ୍ତୁ...',
      hero_explore: 'ଖୋଜନ୍ତୁ',
      world_kicker: '01 / ବିଶ୍ୱ ସ୍ଥିତି',
      world_heading: 'ବୃହତ୍ତର ଚିତ୍ର ଦେଖନ୍ତୁ।',
      help_kicker: '02 / ସହାୟତା ଖୋଜନ୍ତୁ',
      help_heading: 'ସଠିକ୍ ସୂଚନାରୁ ସହାୟତା ଆରମ୍ଭ ହୁଏ।',
      use_my_location: '⌖ ମୋର ସ୍ଥାନ ବ୍ୟବହାର କରନ୍ତୁ',
      filter_all: 'ସବୁ ସେବା',
      filter_health: 'ସ୍ୱାସ୍ଥ୍ୟ',
      filter_food: 'ଖାଦ୍ୟ',
      filter_shelter: 'ଆଶ୍ରୟ',
      filter_water: 'ପାନୀୟ ଜଳ',
      filter_support: 'ସାମୁଦାୟିକ ସହାୟତା',
      pack_kicker: 'ସୁରକ୍ଷା ପ୍ୟାକ୍',
      pack_heading: 'ନେଟୱାର୍କ ନଥିଲେ ମଧ୍ୟ ଆପଣଙ୍କ ଯୋଜନା ପ୍ରସ୍ତୁତ।',
      guide_kicker: '03 / ବିଶ୍ୱ ସୂଚନା ମାର୍ଗଦର୍ଶକ',
      community_kicker: '04 / ସାମୁଦାୟିକ ସଂଯୋଗ',
      community_heading: 'ଏକାଠି କାମ କଲେ ପ୍ରଗତି ହୁଏ।',
      trust_kicker: '05 / ଟ୍ରଷ୍ଟ ସେଣ୍ଟର',
      rumour_kicker: 'ଫରୱାର୍ଡ କରିବା ପୂର୍ବରୁ ଯାଞ୍ଚ କରନ୍ତୁ',
      rumour_heading: 'ତଥ୍ୟ-ଯାଞ୍ଚ ଏବଂ ସ୍ପଷ୍ଟୀକରଣ।',
      family_kicker: 'ଗୋପନୀୟତା-ସୁରକ୍ଷିତ ସୂଚନା',
      family_heading: '“ମୁଁ ସୁରକ୍ଷିତ ଅଛି” ସର୍ଟ-କୋଡ୍ ଚେକ୍-ଇନ୍।'
    },
    bn: {
      nav_overview: 'সংক্ষিপ্ত বিবরণ',
      nav_world: 'বিশ্ব পরিস্থিতি',
      nav_help: 'সাহায্য খুঁজুন',
      nav_pack: 'সুরক্ষা প্যাক',
      nav_guide: 'সহায়ক',
      nav_community: 'সম্প্রদায়',
      nav_response: 'রিপোর্ট ডেস্ক',
      nav_trust: 'বিশ্বাস ও নিরাপত্তা',
      hero_eyebrow: 'একটি সংযুক্ত বিশ্বের জন্য যৌথ সহায়তা',
      hero_lead: 'পরিস্থিতি বুঝুন। জরুরি পরিষেবা খুঁজুন। সাহায্যকারী মানুষ ও সংস্থার সাথে যুক্ত হন।',
      hero_search_ph: 'স্থান, পরিষেবা বা তথ্য খুঁজুন...',
      hero_explore: 'খুঁজুন',
      world_kicker: '01 / বিশ্ব পরিস্থিতি',
      world_heading: 'বৃহত্তর পরিস্থিতি দেখুন।',
      help_kicker: '02 / সাহায্য খুঁজুন',
      help_heading: 'সঠিক তথ্যেই সাহায্য শুরু হয়।',
      use_my_location: '⌖ আমার অবস্থান ব্যবহার করুন',
      filter_all: 'সব পরিষেবা',
      filter_health: 'স্বাস্থ্য',
      filter_food: 'খাদ্য',
      filter_shelter: 'আশ্রয়',
      filter_water: 'পানীয় জল',
      filter_support: 'সামাজিক সহায়তা',
      pack_kicker: 'সুরক্ষা প্যাক',
      pack_heading: 'নেটওয়ার্ক না থাকলেও আপনার পরিকল্পনা প্রস্তুত।',
      guide_kicker: '03 / বৈশ্বিক তথ্য নির্দেশিকা',
      community_kicker: '04 / কমিউনিটি সংযোগ',
      community_heading: 'একসাথে কাজ করলেই সমাধান আসে।',
      trust_kicker: '05 / ট্রাস্ট সেন্টার',
      rumour_kicker: 'শেয়ার করার আগে যাচাই করুন',
      rumour_heading: 'তথ্য যাচাই ও স্পষ্টীকরণ।',
      family_kicker: 'গোপনীয়তা-সুরক্ষিত যোগাযোগ',
      family_heading: '“আমি নিরাপদ আছি” শর্ট-কোড চেক-ইন।'
    }
  };

  function supportedLanguages() {
    return Object.keys(TRANSLATIONS);
  }

  function getTranslation(lang, key) {
    const code = TRANSLATIONS[lang] ? lang : 'en';
    return TRANSLATIONS[code][key] || TRANSLATIONS.en[key] || '';
  }

  function applyTranslations(rootDoc, lang) {
    if (!rootDoc) return 'en';
    const code = TRANSLATIONS[lang] ? lang : 'en';
    if (rootDoc.documentElement) rootDoc.documentElement.lang = code;
    rootDoc.querySelectorAll('[data-i18n]').forEach((el) => {
      const value = getTranslation(code, el.getAttribute('data-i18n'));
      if (value) el.textContent = value;
    });
    rootDoc.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const value = getTranslation(code, el.getAttribute('data-i18n-placeholder'));
      if (value) el.setAttribute('placeholder', value);
    });
    return code;
  }

  return { STORAGE_KEY, TRANSLATIONS, supportedLanguages, getTranslation, applyTranslations };
});
