import React, { useState } from "react";
import { Download, Smartphone } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";
import { Language } from "../utils/i18n";

interface PWAInstallButtonProps {
  lang: Language;
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  lang,
  compact = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const labelInstall =
    lang === "hi" ? "ऐप डाउनलोड करें" : "Download App";
  const labelIOS =
    lang === "hi" ? "फोन में सेव करें" : "Save to Phone";

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`min-h-[40px] rounded-xl bg-blue-700 hover:bg-blue-600 text-white font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm"
        }`}
      >
        <Download className="w-4 h-4" />
        <span>{labelInstall}</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={`min-h-[40px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm"
        }`}
      >
        <Smartphone className="w-4 h-4" />
        <span>{isIOS ? labelIOS : labelInstall}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900">
              {lang === "hi"
                ? "फोन / कंप्यूटर में ऐप डाउनलोड करें"
                : "Install DoodhKhata AI App"}
            </h3>
            {isIOS ? (
              <p className="text-sm text-slate-700 leading-relaxed">
                {lang === "hi" ? (
                  <>
                    1. Safari में नीचे <strong>Share</strong> बटन दबाएं।<br />
                    2. <strong>Add to Home Screen</strong> चुनें।
                  </>
                ) : (
                  <>
                    1. Tap the <strong>Share</strong> button in Safari.<br />
                    2. Scroll down and tap <strong>Add to Home Screen</strong>.
                  </>
                )}
              </p>
            ) : (
              <p className="text-sm text-slate-700 leading-relaxed">
                {lang === "hi"
                  ? "Chrome / Edge के एड्रेस बार में Install आइकन या मेनू (⋮) से 'Install App / Add to Home Screen' चुनें। ऐप बिना इंटरनेट के भी चलेगा।"
                  : "Open browser menu (⋮) or address bar Install icon and select 'Install App' / 'Add to Home Screen' to use offline."}
              </p>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-slate-900 text-white text-sm font-bold cursor-pointer"
            >
              {lang === "hi" ? "ठीक है" : "Got it"}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
