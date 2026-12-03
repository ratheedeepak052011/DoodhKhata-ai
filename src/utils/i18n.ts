export type Language = "en" | "hi";

const LANG_KEY = "doodhkhata_lang_v1";

export function loadSavedLanguage(): Language {
  try {
    const val = localStorage.getItem(LANG_KEY);
    if (val === "hi" || val === "en") return val;
  } catch {
    // Ignore storage access errors
  }
  return "en";
}

export function saveLanguage(lang: Language): void {
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // Ignore storage access errors
  }
}

export const STRINGS = {
  en: {
    brand: "DoodhKhata AI",
    // Nav
    navDaily: "Daily Entry",
    navCalendar: "Khata Calendar",
    navBilling: "Bill & WhatsApp",
    navInsights: "AI Insights",
    navAdmin: "Admin Acc",
    signOut: "Sign Out",
    // Mobile nav
    mobDaily: "Daily",
    mobKhata: "Khata",
    mobBill: "Bill",
    mobInsights: "Insights",
    // First-Step Auth
    firstStepTag: "Step 1 · Admin Sign In",
    setupAdminTitle: "Setup Admin Account",
    setupAdminDesc:
      "Enter your Admin Name, Admin ID, and Phone Number to open DoodhKhata AI.",
    signInTitle: "Admin Sign In",
    signInDesc: "Enter your Admin ID and Phone Number to open the dairy ledger.",
    adminNameLabel: "Admin Name",
    adminPhoneLabel: "Phone Number",
    adminPhonePlaceholder: "Enter 10-digit phone number",
    adminIdLabel: "Admin ID",
    adminIdPlaceholder: "e.g. admin or dairy01",
    claimSubmit: "Setup & Sign In",
    loginSubmit: "Sign In",
    // Daily Entry
    aajTotalPrefix: "Aaj Total",
    literUnit: "Liter",
    recordedCount: "recorded today",
    addCustomerBtn: "Naya Grahak Jodein",
    addSupplierBtn: "Naya Doodh Dene Wala Jodein",
    outgoingTab: "Doodh Jaana (Delivery)",
    incomingTab: "Doodh Aana (Incoming)",
    aajOutgoingLabel: "Aaj Jaana (Sold)",
    aajIncomingLabel: "Aaj Aana (Incoming)",
    aajNetLabel: "Bacha Stock (Net)",
    searchCustomerPlaceholder: "Naam khojein...",
    filterAll: "Sabhi",
    filterPending: "Baaki",
    filterSaved: "Saved",
    morningLabel: "Subah (Morning L)",
    eveningLabel: "Shaam (Evening L)",
    saveBtn: "Save",
    savedBtn: "Saved!",
    khataBtn: "Khata",
    pausedTag: "Chutti (Paused)",
    mistakeTitle: "Mistake Shield Alert",
    mistakeConfirm: "Haan, Save Karein",
    mistakeCancel: "Nahi, Badlein",
    // Calendar
    calendarHeading: "Grahak Khata & Monthly Calendar",
    pauseBtn: "Pause (Chutti — 0L Daily)",
    resumeBtn: "Resume Delivery (Chalu Karein)",
    midMonthStopBtn: "Mid-Month Stop (Beech Mein Band)",
    generateBillBtn: "Generate Monthly Bill",
    // Billing
    savePdfBtn: "Save / Print PDF Receipt",
    whatsappBtn: "WhatsApp Par Bill Bhejein",
    recordPaymentHeading: "Jama Karein (Record Payment)",
    savePaymentBtn: "Jama Karein (Save Payment)",
    // Insights
    totalMilkSold: "Total Milk Sold",
    totalBilling: "Total Billing",
    cashCollected: "Cash Collected",
    pendingDues: "Pending Dues",
    forecastHeading: "Aaj Kitna Doodh Lekar Niklein?",
    forecastBtn: "Get Gemini Forecast for Today",
    nlSearchHeading: "Apne Khate Se Sawal Poochein",
    nlSearchBtn: "Poochein",
    duesListHeading: "Baaki Hisab List (Customers Who Owe Money)",
    // Admin
    adminAccountHeading: "Admin Account",
    adminDetailsHeading: "Admin Details (Name & Phone No.)",
    saveAdminBtn: "Save Admin Details",
    flutterBundleBtn: "Flutter VS Code Bundle",
    offlineNotice: "Offline Mode — Local ledger active",
  },
  hi: {
    brand: "दूधखाता AI",
    // Nav
    navDaily: "रोज़ का हिसाब",
    navCalendar: "खाता कैलेंडर",
    navBilling: "बिल और व्हाट्सऐप",
    navInsights: "AI जानकारी",
    navAdmin: "एडमिन खाता",
    signOut: "लॉग आउट",
    // Mobile nav
    mobDaily: "हिसाब",
    mobKhata: "खाता",
    mobBill: "बिल",
    mobInsights: "जानकारी",
    // First-Step Auth
    firstStepTag: "पहला चरण · एडमिन साइन इन",
    setupAdminTitle: "एडमिन खाता बनाएं",
    setupAdminDesc:
      "दूधखाता AI शुरू करने के लिए अपना नाम, एडमिन आईडी और फ़ोन नंबर डालें।",
    signInTitle: "एडमिन साइन इन",
    signInDesc: "अपना डेयरी खाता खोलने के लिए एडमिन आईडी और फ़ोन नंबर डालें।",
    adminNameLabel: "एडमिन का नाम",
    adminPhoneLabel: "फ़ोन नंबर",
    adminPhonePlaceholder: "10 अंकों का फ़ोन नंबर डालें",
    adminIdLabel: "एडमिन आईडी",
    adminIdPlaceholder: "जैसे admin या dairy01",
    claimSubmit: "खाता बनाएं और शुरू करें",
    loginSubmit: "साइन इन करें",
    // Daily Entry
    aajTotalPrefix: "आज कुल",
    literUnit: "लीटर",
    recordedCount: "का आज का हिसाब लिखा गया",
    addCustomerBtn: "नया ग्राहक जोड़ें",
    addSupplierBtn: "नया दूध देने वाला जोड़ें",
    outgoingTab: "दूध जाना (ग्राहक)",
    incomingTab: "दूध आना (आवक / किसान)",
    aajOutgoingLabel: "आज जाना (बिक्री)",
    aajIncomingLabel: "आज आना (आवक)",
    aajNetLabel: "बचा स्टॉक (अंतर)",
    searchCustomerPlaceholder: "नाम खोजें...",
    filterAll: "सभी",
    filterPending: "बाकी",
    filterSaved: "सेव्ड",
    morningLabel: "सुबह (लीटर)",
    eveningLabel: "शाम (लीटर)",
    saveBtn: "सेव करें",
    savedBtn: "सेव हुआ!",
    khataBtn: "खाता",
    pausedTag: "छुट्टी (बंद)",
    mistakeTitle: "गलती सुरक्षा अलर्ट",
    mistakeConfirm: "हाँ, सेव करें",
    mistakeCancel: "नहीं, बदलें",
    // Calendar
    calendarHeading: "ग्राहक खाता और मासिक कैलेंडर",
    pauseBtn: "छुट्टी करें (रोज़ 0L)",
    resumeBtn: "डिलीवरी फिर चालू करें",
    midMonthStopBtn: "बीच महीने में बंद करें",
    generateBillBtn: "मासिक बिल बनाएं",
    // Billing
    savePdfBtn: "पीडीएफ रसीद सेव / प्रिंट करें",
    whatsappBtn: "व्हाट्सऐप पर बिल भेजें",
    recordPaymentHeading: "जमा करें (भुगतान लिखें)",
    savePaymentBtn: "पैसे जमा करें",
    // Insights
    totalMilkSold: "कुल दूध बिका",
    totalBilling: "कुल बिलिंग",
    cashCollected: "नकद जमा",
    pendingDues: "बाकी उधारी",
    forecastHeading: "आज कितना दूध लेकर निकलें?",
    forecastBtn: "आज का AI अनुमान देखें",
    nlSearchHeading: "अपने खाते से सवाल पूछें",
    nlSearchBtn: "पूछें",
    duesListHeading: "बाकी हिसाब लिस्ट (जिन पर पैसे बाकी हैं)",
    // Admin
    adminAccountHeading: "एडमिन खाता",
    adminDetailsHeading: "एडमिन विवरण (नाम और फ़ोन नंबर)",
    saveAdminBtn: "विवरण सेव करें",
    flutterBundleBtn: "Flutter कोड देखें",
    offlineNotice: "ऑफ़लाइन मोड — लोकल डेटा चालू है",
  },
} as const;
