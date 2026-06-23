import React, { useState, useEffect, useRef } from "react";
import { Room, Player } from "../types";

interface LobbyViewProps {
  room: Room;
  myId: string;
  onLeave: () => void;
  onSwapSeat: (seatIndex: number) => void;
  onToggleReady: () => void;
  onStartGame: () => void;
  onKickPlayer: (targetId: string) => void;
  onTransferOwner: (targetId: string) => void;
  chatMessages: { nickname: string; message: string }[];
  onSendChat: (message: string) => void;
  onEnterSpectate?: () => void;
  swapCooldownTimer: number;
  onProposeSwap: (targetPlayerId: string) => void;
}

export default function LobbyView({
  room,
  myId,
  onLeave,
  onSwapSeat,
  onToggleReady,
  onStartGame,
  onKickPlayer,
  onTransferOwner,
  chatMessages,
  onSendChat,
  onEnterSpectate,
  swapCooldownTimer,
  onProposeSwap,
}: LobbyViewProps) {
  const [chatInp, setChatInp] = useState("");
  const [contextMenu, setContextMenu] = useState<{
    show: boolean;
    x: number;
    y: number;
    targetId: string;
  }>({ show: false, x: 0, y: 0, targetId: "" });

  const chatContainerRef = useRef<HTMLDivElement>(null);

  // Auto scroll chat box down
  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [chatMessages]);

  const me = room.players.find((p) => p.id === myId);
  const isOwner = room.ownerId === myId;
  const isMeSpectator = me && me.seatIndex >= 10;

  // Handle Seat interaction
  const handleSeatClick = (seatIdx: number, pOccupied?: Player, event?: React.MouseEvent) => {
    if (pOccupied) {
      // Anyone can right-click/click another player's seat to propose a swap!
      if (pOccupied.id !== myId && event) {
        event.preventDefault();
        event.stopPropagation();
        setContextMenu({
          show: true,
          x: event.clientX,
          y: event.clientY,
          targetId: pOccupied.id,
        });
      }
    } else {
      // If clicked empty seat, request seat switch on the server
      onSwapSeat(seatIdx);
      // Close context menu if any open
      setContextMenu({ show: false, x: 0, y: 0, targetId: "" });
    }
  };

  const handleChatSend = () => {
    if (chatInp.trim()) {
      onSendChat(chatInp.trim());
      setChatInp("");
    }
  };

  const handleChatKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      handleChatSend();
    }
  };

  // Close context menu on generic click
  useEffect(() => {
    const handleClose = () => {
      setContextMenu((prev) => (prev.show ? { ...prev, show: false } : prev));
    };
    window.addEventListener("click", handleClose);
    return () => window.removeEventListener("click", handleClose);
  }, []);

  const seatsArray = Array(10).fill(null);
  const spectatorSeatsArray = Array(4).fill(null);

  room.players.forEach((p) => {
    if (p.seatIndex >= 0 && p.seatIndex < 10) {
      seatsArray[p.seatIndex] = p;
    } else if (p.seatIndex >= 10 && p.seatIndex < 14) {
      spectatorSeatsArray[p.seatIndex - 10] = p;
    }
  });

  return (
    <div className="min-h-screen w-full flex flex-col justify-between p-6 bg-gradient-to-br from-indigo-900 to-indigo-950 text-white select-none relative font-sans">
      
      {/* Lobby Header */}
      <header className="flex flex-col md:flex-row justify-between items-center bg-white/5 border border-white/10 rounded-2xl p-4 backdrop-blur-md shadow-lg gap-4">
        <div className="flex items-center gap-4">
          <button
            onClick={onLeave}
            className="px-5 py-2 bg-rose-500/80 hover:bg-rose-500 text-white text-xs font-bold rounded-lg shadow-md active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer"
          >
            ❌ 退出房间
          </button>
          
          <div className="text-sm bg-neutral-850 px-4 py-1.5 rounded-lg border border-neutral-700/50">
            房间号: <span className="font-mono font-bold text-amber-400 text-base ml-1">{room.id}</span>
          </div>
        </div>

        <div className="text-center md:text-right">
          <h2 className="text-sm text-indigo-200 font-semibold">1v1 战队竞技大厅 (10席对战 + 4席观战)</h2>
          <p className="text-[10px] text-white/50 mt-0.5">房主可对其他空降槽位进行右键或点击式精细化管理</p>
        </div>
      </header>

      {/* Main Seat Layout */}
      <main className="my-6 max-w-5xl w-full mx-auto flex-1 flex flex-col justify-center gap-6">
        {/* Active Seats Section */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-bold text-teal-400 tracking-wider uppercase">⚔️ 擂台对战席 (10个)</span>
            <span className="text-[10px] text-white/40">(至少2名对战玩家准备后可开战)</span>
          </div>
          <div className="grid grid-cols-5 gap-3 md:gap-4 w-full">
            {seatsArray.map((pOccupied, index) => {
              const isMe = pOccupied?.id === myId;
              const isSeatOwner = pOccupied?.id === room.ownerId;

              return (
                <div
                  key={index}
                  onClick={(e) => handleSeatClick(index, pOccupied, e)}
                  className={`relative aspect-square rounded-2xl flex flex-col items-center justify-center transition-all duration-300 transform border-2 cursor-pointer
                    ${
                      pOccupied
                        ? "bg-white text-slate-800 border-teal-500 shadow-xl shadow-teal-900/25 hover:scale-102"
                        : "bg-white/5 border-dashed border-white/20 hover:bg-white/10 hover:border-white/30"
                    }
                  `}
                >
                  <div className="absolute top-2 left-2 text-[10px] font-mono text-neutral-400">
                    #{index + 1}
                  </div>

                  {pOccupied && (
                    <div className="absolute -top-3.5 flex flex-wrap gap-1 justify-center w-full px-1">
                      {isSeatOwner && (
                        <span className="bg-amber-400 text-amber-950 text-[9px] font-bold px-2 py-0.5 rounded-full shadow-sm">
                          房主
                        </span>
                      )}
                      {pOccupied.isReady && !isSeatOwner && (
                        <span className="bg-emerald-500 text-white text-[9px] font-bold px-2 py-0.5 rounded-full shadow-sm">
                          已准备
                        </span>
                      )}
                    </div>
                  )}

                  <div className="text-2xl md:text-3xl mb-1 filter drop-shadow">
                    {pOccupied ? "🐑" : "🪹"}
                  </div>

                  <p className="text-xs font-semibold px-2 text-center truncate max-w-full font-sans">
                    {pOccupied ? pOccupied.name : "空位"}
                    {pOccupied && isMe && <span className="text-[10px] font-normal text-teal-600 block">(你)</span>}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Spectator Seats Section */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-bold text-amber-400 tracking-wider uppercase">👓 旁听观战席 (4个)</span>
            <span className="text-[10px] text-white/40">(坐于此位不参与对决，可实时观看全场战况与吐槽聊天)</span>
          </div>
          <div className="grid grid-cols-4 gap-3 md:gap-4 w-full">
            {spectatorSeatsArray.map((pOccupied, idx) => {
              const seatIdx = 10 + idx;
              const isMe = pOccupied?.id === myId;
              const isSeatOwner = pOccupied?.id === room.ownerId;

              return (
                <div
                  key={seatIdx}
                  onClick={(e) => handleSeatClick(seatIdx, pOccupied, e)}
                  className={`relative py-3 rounded-2xl flex flex-col items-center justify-center transition-all duration-300 transform border-2 cursor-pointer
                    ${
                      pOccupied
                        ? "bg-slate-800 text-white border-amber-500 shadow-xl shadow-amber-950/25 hover:scale-102"
                        : "bg-white/5 border-dashed border-white/20 hover:bg-white/10 hover:border-white/30"
                    }
                  `}
                >
                  <div className="absolute top-2 left-2 text-[10px] font-mono text-neutral-400">
                    观战席 #{idx + 1}
                  </div>

                  {pOccupied && (
                    <div className="absolute -top-3.5 flex flex-wrap gap-1 justify-center w-full px-1">
                      {isSeatOwner && (
                        <span className="bg-amber-400 text-amber-950 text-[9px] font-bold px-2 py-0.5 rounded-full shadow-sm">
                          房主
                        </span>
                      )}
                      <span className="bg-amber-500 text-white text-[9px] font-bold px-2 py-0.5 rounded-full shadow-sm">
                        观战中
                      </span>
                    </div>
                  )}

                  <div className="text-2xl mb-1 filter drop-shadow">
                    {pOccupied ? "🎓" : "👓"}
                  </div>

                  <p className="text-xs font-semibold px-2 text-center truncate max-w-full font-sans">
                    {pOccupied ? pOccupied.name : "空位"}
                    {pOccupied && isMe && <span className="text-[10px] font-normal text-amber-400 block">(你)</span>}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </main>

      {/* Lobby Footer Layout (Chats + Action Buttons) */}
      <footer className="grid grid-cols-1 md:grid-cols-3 gap-6 items-end bg-white/5 border border-white/10 rounded-2xl p-5 backdrop-blur-md shadow-lg">
        
        {/* Real-time chat log */}
        <div className="md:col-span-2 bg-indigo-950/70 border border-white/10 rounded-xl p-3 flex flex-col gap-2 shadow-inner h-[180px]">
          <div ref={chatContainerRef} className="flex-1 overflow-y-auto space-y-1.5 px-1 pr-2 scrollbar-thin">
            {chatMessages.map((msg, idx) => (
              <div key={idx} className="text-xs leading-relaxed font-sans">
                <span className="text-teal-300 font-bold mr-1">{msg.nickname}:</span>
                <span className="text-white/90">{msg.message}</span>
              </div>
            ))}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={chatInp}
              onChange={(e) => setChatInp(e.target.value)}
              onKeyDown={handleChatKeyDown}
              placeholder="吹水聊天，胜负已定..."
              className="flex-1 text-sm bg-white/10 border border-white/10 rounded-lg px-3 py-2 text-white placeholder-white/30 focus:outline-none focus:border-indigo-400"
            />
            <button
              onClick={handleChatSend}
              className="px-4 py-2 bg-indigo-500 hover:bg-indigo-600 text-xs font-bold rounded-lg shadow transition-colors cursor-pointer"
            >
              发送
            </button>
          </div>
        </div>

        {/* Action Panel */}
        <div className="flex flex-col gap-2 items-stretch justify-end h-full">
          <div className="space-y-1 text-center md:text-right text-xs text-white/50 mb-2">
            <div>房间连接数: <span className="text-teal-400 font-bold">{room.players.length} / 14</span></div>
            <div>满 2 人即可展开擂台大战</div>
          </div>

          {room.gameActive ? (
            <div className="space-y-2">
              <div className="text-center p-2 bg-teal-500/10 border border-teal-500/20 text-teal-400 text-xs font-bold rounded-lg animate-pulse">
                🎮 战鼓敲响！对决正火热交锋中...
              </div>
              <button
                onClick={onEnterSpectate}
                className="w-full py-3.5 bg-gradient-to-r from-teal-400 to-emerald-500 hover:from-teal-300 hover:to-emerald-400 text-slate-950 text-sm font-extrabold rounded-xl shadow-lg hover:shadow-teal-500/20 active:scale-95 transition-all cursor-pointer text-center block"
              >
                📺 立即进入实时转播观战
              </button>
            </div>
          ) : isMeSpectator ? (
            <div className="text-center p-4 bg-amber-500/10 border border-amber-500/20 rounded-xl">
              <span className="text-xs font-bold text-amber-400 block mb-1">👓 观战中</span>
              <span className="text-[10px] text-white/50">无需准备，当房主开启比赛时会自动带您入场观影聊天！</span>
            </div>
          ) : isOwner ? (
            <button
              onClick={onStartGame}
              className="w-full py-4 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-amber-950 text-base font-extrabold rounded-xl shadow-lg hover:shadow-amber-500/20 active:scale-95 transition-all cursor-pointer"
            >
              🚀 开始对擂大战
            </button>
          ) : (
            <button
              onClick={onToggleReady}
              className={`w-full py-4 text-white text-base font-extrabold rounded-xl shadow-lg transition-all active:scale-95 cursor-pointer
                ${
                  me?.isReady
                    ? "bg-rose-500 hover:bg-rose-600 shadow-rose-950/25"
                    : "bg-emerald-500 hover:bg-emerald-600 shadow-emerald-950/25"
                }
              `}
            >
              {me?.isReady ? "🛑 取消准备" : "🌟 准备就绪"}
            </button>
          )}
        </div>
      </footer>

      {/* Owner contextual settings menus absolutely positioned */}
      {contextMenu.show && (
        <div
          style={{ left: contextMenu.x, top: contextMenu.y }}
          className="fixed bg-white text-slate-800 rounded-xl shadow-2xl border border-neutral-200 overflow-hidden flex flex-col z-50 animate-in fade-in zoom-in-95 duration-100 select-none min-w-[140px]"
        >
          {/* Propose Seat Swap (Available to all players targeting another human) */}
          <button
            disabled={swapCooldownTimer > 0}
            onClick={() => {
              onProposeSwap(contextMenu.targetId);
              setContextMenu({ show: false, x: 0, y: 0, targetId: "" });
            }}
            className={`px-4 py-2.5 text-left text-xs font-semibold transition-colors cursor-pointer flex justify-between items-center gap-2 ${
              swapCooldownTimer > 0
                ? "bg-neutral-50 text-neutral-400 cursor-not-allowed"
                : "hover:bg-indigo-50 hover:text-indigo-600 text-slate-700"
            }`}
          >
            <span>🔄 申请交换位置</span>
            {swapCooldownTimer > 0 && (
              <span className="text-[10px] text-amber-500 font-mono bg-amber-50 px-1.5 py-0.5 rounded">
                冷却 {swapCooldownTimer}s
              </span>
            )}
          </button>

          {/* Owner-Specific options */}
          {isOwner && (
            <>
              <button
                onClick={() => {
                  onTransferOwner(contextMenu.targetId);
                  setContextMenu({ show: false, x: 0, y: 0, targetId: "" });
                }}
                className="px-4 py-2.5 text-left text-xs font-semibold hover:bg-indigo-50 hover:text-indigo-600 transition-colors cursor-pointer text-slate-700 border-t border-neutral-100"
              >
                👑 转移房主
              </button>

              <button
                onClick={() => {
                  onKickPlayer(contextMenu.targetId);
                  setContextMenu({ show: false, x: 0, y: 0, targetId: "" });
                }}
                className="px-4 py-2.5 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer border-t border-neutral-100"
              >
                🚨 强制踢出
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
