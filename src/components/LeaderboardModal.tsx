import React from "react";
import { LeaderboardEntry } from "../types";

interface LeaderboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  entries: LeaderboardEntry[];
}

export default function LeaderboardModal({ isOpen, onClose, entries }: LeaderboardModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-neutral-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div 
        id="leaderboard-modal"
        className="w-full max-w-md bg-white border border-neutral-100 rounded-3xl shadow-2xl p-6 relative overflow-hidden animate-in fade-in zoom-in-95 duration-200"
      >
        <button
          onClick={onClose}
          className="absolute right-4 top-4 text-neutral-400 hover:text-neutral-600 font-sans text-xl font-bold cursor-pointer transition-colors"
        >
          &times;
        </button>

        <div className="text-center mb-6">
          <span className="text-4xl">🏆</span>
          <h2 className="text-2xl font-bold text-neutral-800 tracking-tight mt-2 font-sans">
            消除榜 · 荣耀排行
          </h2>
          <p className="text-xs text-neutral-400 mt-1">记录消除羊群数量最多、速度最快的英勇牧人</p>
        </div>

        <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
          {entries.length === 0 ? (
            <div className="text-center py-8 text-neutral-400 text-sm italic">
              暂无记录，快去开启一局对战夺取荣耀吧！
            </div>
          ) : (
            entries.map((entry, index) => {
              const minutes = Math.floor(entry.time / 60);
              const seconds = entry.time % 60;
              const clockStr = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;

              let medalBadge = "";
              let rowStyle = "bg-neutral-52/30 text-neutral-700";
              if (index === 0) {
                medalBadge = "🥇";
                rowStyle = "bg-amber-50 text-amber-800 font-semibold border border-amber-200/50";
              } else if (index === 1) {
                medalBadge = "🥈";
                rowStyle = "bg-slate-50 text-slate-700 font-semibold border border-slate-200/50";
              } else if (index === 2) {
                medalBadge = "🥉";
                rowStyle = "bg-amber-50/40 text-amber-900/80 font-semibold border border-amber-100";
              }

              return (
                <div
                  key={index}
                  className={`flex items-center justify-between px-4 py-3 rounded-xl transition-all ${rowStyle}`}
                >
                  <div className="flex items-center gap-3">
                    <span className="w-6 text-sm font-bold text-neutral-400 text-center">
                      {medalBadge || index + 1}
                    </span>
                    <span className="font-medium text-sm font-sans truncate max-w-[150px]">
                      {entry.nickname}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-mono opacity-90">
                    <span className="bg-white/70 px-2 py-0.5 rounded-md shadow-sm border border-neutral-100">
                      {entry.eliminated} 张
                    </span>
                    <span className="text-neutral-500 font-sans">{clockStr}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <button
          onClick={onClose}
          className="mt-6 w-full py-3 bg-teal-500 hover:bg-teal-600 text-white font-semibold rounded-xl shadow-lg shadow-teal-500/20 active:scale-95 transition-all text-sm cursor-pointer"
        >
          确定
        </button>
      </div>
    </div>
  );
}
