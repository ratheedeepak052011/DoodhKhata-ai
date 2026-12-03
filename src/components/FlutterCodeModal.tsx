import React, { useState } from "react";
import { Check, Copy, FolderTree, Smartphone } from "lucide-react";
import { FLUTTER_FILES, FLUTTER_FOLDER_TREE } from "../data/flutterProjectBundle";

export const FlutterCodeView: React.FC = () => {
  const [selectedPath, setSelectedPath] = useState(FLUTTER_FILES[0].path);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const activeFile =
    FLUTTER_FILES.find((f) => f.path === selectedPath) ?? FLUTTER_FILES[0];

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPath(id);
      setTimeout(() => setCopiedPath(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-blue-700 font-bold text-sm">
            <Smartphone className="w-4 h-4" />
            <span>Flutter + SQLite (sqflite) + Firebase Firestore</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            VS Code Windows Project Bundle (DoodhKhata AI Android)
          </h1>
          <p className="text-sm text-slate-600">
            Copy the folder structure, pubspec.yaml, SQLite schema, Firestore sync service, and all 4 Dart screens directly into your local Flutter workspace.
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Folder Structure + File List */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <FolderTree className="w-4 h-4 text-slate-600" />
                <span>Folder Structure</span>
              </span>
              <button
                type="button"
                onClick={() => handleCopy(FLUTTER_FOLDER_TREE, "tree")}
                className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
              >
                {copiedPath === "tree" ? "Copied" : "Copy tree"}
              </button>
            </div>
            <pre className="text-xs font-mono bg-slate-950 text-slate-100 p-4 rounded-xl overflow-x-auto leading-relaxed">
              {FLUTTER_FOLDER_TREE}
            </pre>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-3 space-y-1">
            {FLUTTER_FILES.map((file) => (
              <button
                key={file.path}
                type="button"
                onClick={() => setSelectedPath(file.path)}
                className={`w-full text-left px-3.5 py-3 rounded-xl transition-colors cursor-pointer ${
                  selectedPath === file.path
                    ? "bg-blue-50 text-blue-900 font-bold"
                    : "hover:bg-slate-50 text-slate-700"
                }`}
              >
                <p className="text-sm truncate">{file.title}</p>
                <p className="text-xs font-mono text-slate-500 truncate">
                  {file.path}
                </p>
              </button>
            ))}
          </div>
        </aside>

        {/* Right: Code Viewer */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {activeFile.title}
              </h2>
              <p className="text-xs text-slate-600">{activeFile.description}</p>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(activeFile.code, activeFile.path)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              {copiedPath === activeFile.path ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>Copied Code</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copy {activeFile.path.split("/").pop()}</span>
                </>
              )}
            </button>
          </div>

          <pre className="p-5 bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto max-h-[640px] leading-relaxed">
            <code>{activeFile.code}</code>
          </pre>
        </section>
      </div>
    </div>
  );
};
