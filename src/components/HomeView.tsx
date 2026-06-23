import React, { useState } from "react";

interface HomeViewProps {
  nickname: string;
  onEditNickname: () => void;
  onStartSinglePlayer: () => void;
  onOpenModeModal: () => void;
  onShowLeaderboard: () => void;
  onShowTestGuide: () => void;
}

export default function HomeView({
  nickname,
  onEditNickname,
  onStartSinglePlayer,
  onOpenModeModal,
  onShowLeaderboard,
  onShowTestGuide,
}: HomeViewProps) {
  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center px-4 relative overflow-hidden bg-gradient-to-br from-teal-500 via-blue-500 to-indigo-600">
      {/* Dynamic Floating Background Orbs for atmospheric elegance */}
      <div className="absolute w-[400px] h-[400px] bg-sky-400/20 rounded-full blur-3xl -top-20 -left-20 animate-pulse pointer-events-none" />
      <div className="absolute w-[500px] h-[500px] bg-teal-400/10 rounded-full blur-3xl -bottom-40 -right-20 animate-pulse delay-700 pointer-events-none" />

      {/* Top action header bar */}
      <div className="absolute top-6 left-6 right-6 flex justify-between items-center z-10 select-none">
        <button
          onClick={onShowLeaderboard}
          className="flex items-center gap-2 px-4 py-2.5 bg-white/20 hover:bg-white/30 text-white rounded-full backdrop-blur-md border border-white/20 text-sm font-semibold transition-all shadow-md active:scale-95 cursor-pointer"
        >
          🏆 荣耀大奖榜
        </button>

        <div className="flex items-center gap-3">
          <button
            onClick={onShowTestGuide}
            className="px-4 py-2.5 bg-yellow-400/25 hover:bg-yellow-400/35 text-yellow-100 rounded-full backdrop-blur-md border border-yellow-300/20 text-sm font-semibold transition-all shadow-md cursor-pointer mr-2"
          >
            🧪 联机测试技巧
          </button>
          
          <div 
            onClick={onEditNickname}
            className="flex items-center gap-2 px-4 py-2 bg-white/20 text-white rounded-full backdrop-blur-md border border-white/25 cursor-pointer hover:bg-white/35 transition-all shadow-md"
          >
            <span className="font-semibold text-sm max-w-[120px] truncate">{nickname}</span>
            <span className="text-xs text-white/70">✏️</span>
          </div>
        </div>
      </div>

      {/* Hero Menu Container */}
      <div className="w-full max-w-md bg-white/10 backdrop-blur-xl border border-white/15 rounded-[36px] shadow-2xl p-8 flex flex-col items-center select-none text-center transform transition-all hover:shadow-cyan-500/10 hover:shadow-2xl">
        
        {/* Animated App Icon & Logo container */}
        <div className="w-24 h-24 bg-white/15 hover:bg-white/20 rounded-3xl flex items-center justify-center text-5xl shadow-xl border border-white/20 mb-6 animate-bounce duration-1000">
          🧶
        </div>

        <h1 className="text-4xl font-extrabold text-white tracking-tight leading-none mb-2 drop-shadow-sm font-sans">
          羊羊消消乐
        </h1>
        <p className="text-sm text-teal-100/80 mb-8 font-medium">
          极速匹配 · 1v1 二人实时对战竞技版
        </p>

        {/* Dynamic Action Buttons */}
        <div className="w-full space-y-4">
          <button
            onClick={onStartSinglePlayer}
            className="w-full py-4 bg-gradient-to-r from-teal-400 to-emerald-400 hover:from-teal-300 hover:to-emerald-300 text-slate-900 text-lg font-bold rounded-2xl shadow-xl shadow-teal-900/15 hover:shadow-emerald-400/20 transition-all active:scale-98 cursor-pointer"
          >
            开始单人练习
          </button>

          <button
            onClick={onOpenModeModal}
            className="w-full py-4 bg-white/15 hover:bg-white/25 text-white text-lg font-bold rounded-2xl border border-white/10 hover:border-white/25 transition-all active:scale-98 cursor-pointer"
          >
            1v1 联机竞技对决
          </button>
        </div>

        {/* Footer info inside menu */}
        <div className="mt-8 pt-6 border-t border-white/10 w-full flex justify-between items-center text-xs text-teal-200/60 font-mono">
          <span>PORT: 3000</span>
          <span>ONLINE PLAYERS: ACTIVE</span>
        </div>
      </div>
    </div>
  );
}
