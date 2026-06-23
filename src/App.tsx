import React, { useState, useEffect } from "react";
import { io } from "socket.io-client";
import { Room, LeaderboardEntry } from "./types";
import HomeView from "./components/HomeView";
import LobbyView from "./components/LobbyView";
import GameView from "./components/GameView";
import LeaderboardModal from "./components/LeaderboardModal";
import HowToTestModal from "./components/HowToTestModal";
import { Key } from "lucide-react";

// Initialize socket client (automatically points to the host on port 3000)
const socket = io();

export default function App() {
  const [nickname, setNickname] = useState<string>("");
  const [myId, setMyId] = useState<string>("");
  const [view, setView] = useState<"home" | "lobby" | "game">("home");

  // Room states
  const [room, setRoom] = useState<Room | null>(null);
  const [chatMessages, setChatMessages] = useState<{ nickname: string; message: string }[]>([]);

  // Modals
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState(false);
  const [isTestGuideOpen, setIsTestGuideOpen] = useState(false);
  const [isJoinModalOpen, setIsJoinModalOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isModeModalOpen, setIsModeModalOpen] = useState(false);

  // Field inputs
  const [roomInput, setRoomInput] = useState("");
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);

  // Real-time active gameplay notification alerts
  const [sabotageNotif, setSabotageNotif] = useState<{ message: string; type: string } | null>(null);

  // Seat swap states
  const [activeSwapProposal, setActiveSwapProposal] = useState<{ requesterId: string; requesterName: string } | null>(null);
  const [swapCooldownTimer, setSwapCooldownTimer] = useState<number>(0);

  // Custom non-blocking modal replacement states
  const [toast, setToast] = useState<{ message: string; type: "info" | "error" | "success" } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{ message: string; onConfirm: () => void } | null>(null);
  const [isEditNicknameOpen, setIsEditNicknameOpen] = useState(false);
  const [editNicknameValue, setEditNicknameValue] = useState("");

  const showToast = (message: string, type: "info" | "error" | "success" = "info") => {
    setToast({ message, type });
  };

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => {
        setToast(null);
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  // 1. Initialise player profile nicknames
  useEffect(() => {
    let saved = localStorage.getItem("game_nickname");
    if (!saved || !saved.trim()) {
      saved = `游客_${Math.floor(Math.random() * 900) + 100}`;
      localStorage.setItem("game_nickname", saved);
    }
    setNickname(saved);

    // Save socket connection identifier
    socket.on("connect", () => {
      setMyId(socket.id || "");
    });

    if (socket.id) {
      setMyId(socket.id);
    }

    // Connect socket on demands
    socket.emit("get_leaderboard");

    // Clean connections on unmount
    return () => {
      socket.off("connect");
    };
  }, []);

  // 2. Register all Event Triggers
  useEffect(() => {
    // Room states syncs
    socket.on("room_state", (updatedRoom: Room) => {
      const isMeInRoom = updatedRoom.players.some((p) => p.id === socket.id);
      if (isMeInRoom) {
        setRoom(updatedRoom);
        setView("lobby");
      }
    });

    // Match launched
    socket.on("game_started", (initRoom: Room) => {
      setRoom(initRoom);
      setSabotageNotif(null);
      setView("game");
    });

    // Real-time board, scores, tray slots revisions
    socket.on("game_state", (updatedRoom: Room) => {
      setRoom(updatedRoom);
    });

    // Direct game logs error responses
    socket.on("error_msg", (msg: string) => {
      showToast(msg, "error");
    });

    // Received context sabotage alerts
    socket.on("recv_sabotage_notif", ({ type, senderName }: { type: string; senderName: string }) => {
      let effectMessage = "";
      if (type === "chaos") {
        effectMessage = `🎯 玩家 [${senderName}] 使用“混沌打乱”席卷了您的牌局！卡牌重编已就绪。`;
      } else if (type === "fog") {
        effectMessage = `🌫️ 玩家 [${senderName}] 对您抛下了一枚“迷雾弹”，屏幕将模糊 6 秒！`;
      } else if (type === "lock") {
        effectMessage = `🔒 玩家 [${senderName}] 的封锁符印锁死了您的第7个卡槽 6 秒！`;
      } else if (type === "add_tiles") {
        effectMessage = `🧱 玩家 [${senderName}] 甩击堆砌了 3 张扰乱性卡牌并堆在棋盘底部！`;
      }

      setSabotageNotif({ message: effectMessage, type });
      
      // Decay warnings alerts
      setTimeout(() => {
        setSabotageNotif(null);
      }, 5000);
    });

    // Highscores updates
    socket.on("leaderboard_update", (list: LeaderboardEntry[]) => {
      setLeaderboard(list);
    });

    // Kicked out action
    socket.on("kicked_out", () => {
      showToast("🛑 你已被房主请出房间！", "info");
      setView("home");
      setRoom(null);
      setChatMessages([]);
    });

    // Chat synchronisation
    socket.on("chat_broadcast", (payload: { nickname: string; message: string }) => {
      setChatMessages((prev) => [...prev, payload]);
    });

    // Recv swap seat proposal
    socket.on("recv_swap_proposal", (payload: { requesterId: string; requesterName: string }) => {
      setActiveSwapProposal(payload);
    });

    // Swap cooldown listener
    socket.on("swap_cooldown", ({ duration }: { duration: number }) => {
      setSwapCooldownTimer(duration);
    });

    // Cleanup events listeners on unmount
    return () => {
      socket.off("room_state");
      socket.off("game_started");
      socket.off("game_state");
      socket.off("error_msg");
      socket.off("recv_sabotage_notif");
      socket.off("leaderboard_update");
      socket.off("kicked_out");
      socket.off("chat_broadcast");
      socket.off("recv_swap_proposal");
      socket.off("swap_cooldown");
    };
  }, []);

  // Swap cooldown decreasing timer loop
  useEffect(() => {
    if (swapCooldownTimer <= 0) return;
    const interval = setInterval(() => {
      setSwapCooldownTimer((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [swapCooldownTimer]);

  // Handle auto-decline timeout for active proposal
  useEffect(() => {
    if (!activeSwapProposal) return;
    const timeout = setTimeout(() => {
      socket.emit("respond_swap", { requesterId: activeSwapProposal.requesterId, action: "decline" });
      setActiveSwapProposal(null);
      showToast("⏱️ 换座请求处理超时，已自动谢绝。", "info");
    }, 5000);
    return () => clearTimeout(timeout);
  }, [activeSwapProposal]);

  // 3. User operations handlers
  const handleEditNickname = () => {
    setEditNicknameValue(nickname);
    setIsEditNicknameOpen(true);
  };

  const handleSaveNickname = (newName: string) => {
    const trimmed = newName.trim();
    if (trimmed) {
      const clean = trimmed.slice(0, 8);
      setNickname(clean);
      localStorage.setItem("game_nickname", clean);
      setIsEditNicknameOpen(false);
      showToast("名号修改成功 ✨", "success");
    } else {
      showToast("名号不能为空 ⚠️", "error");
    }
  };

  const handleStartSinglePlayer = () => {
    setView("game");
  };

  const handleCreateRoomSubmit = () => {
    if (!roomInput.trim() || roomInput.trim().length > 4) {
      showToast("请输入 1-4 位高辨识度的数字房间号", "error");
      return;
    }
    socket.emit("create_room", {
      roomId: roomInput.trim(),
      nickname,
    });
    setIsCreateModalOpen(false);
    setIsModeModalOpen(false);
    setRoomInput("");
    setChatMessages([]);
  };

  const handleJoinRoomSubmit = () => {
    if (!roomInput.trim()) {
      showToast("请输入需要加入的目标房间号", "error");
      return;
    }
    socket.emit("join_room", {
      roomId: roomInput.trim(),
      nickname,
    });
    setIsJoinModalOpen(false);
    setIsModeModalOpen(false);
    setRoomInput("");
    setChatMessages([]);
  };

  // Seating Swapping
  const handleSwapSeat = (seatIndex: number) => {
    if (swapCooldownTimer > 0) {
      showToast(`⚠️ 您当前处于换座冷却中，请等待 ${swapCooldownTimer} 秒。`, "error");
      return;
    }
    socket.emit("swap_seat", { seatIndex });
  };

  const handleProposeSwap = (targetPlayerId: string) => {
    if (swapCooldownTimer > 0) {
      showToast(`⚠️ 您当前处于换座冷却中，请等待 ${swapCooldownTimer} 秒。`, "error");
      return;
    }
    socket.emit("propose_swap", { targetPlayerId });
  };

  // Ready state mutating
  const handleToggleReady = () => {
    socket.emit("toggle_ready");
  };

  const handleStartGame = () => {
    socket.emit("start_game");
  };

  const handleKickPlayer = (targetId: string) => {
    socket.emit("kick_player", { targetId });
  };

  const handleTransferOwner = (targetId: string) => {
    socket.emit("transfer_owner", { targetId });
  };

  const handleSendChatMessage = (msg: string) => {
    socket.emit("chat_message", { message: msg, nickname });
  };

  const handleLeaveRoom = () => {
    setConfirmDialog({
      message: "是否确定离开当前房间的预备席，退回到主大厅？",
      onConfirm: () => {
        socket.emit("leave_room");
        setView("home");
        setRoom(null);
        setChatMessages([]);
        setConfirmDialog(null);
      }
    });
  };

  // Match ending outcome submitter
  const handleGameViewExit = (eliminated: number, timeSec: number) => {
    // Submit score regardless of success or failure
    socket.emit("submit_score", {
      nickname: nickname || "匿名",
      eliminated: eliminated || 0,
      time: timeSec || 120,
    });

    if (view === "game" && room) {
      // If multiplayer, surrender and return to the room lobby
      socket.emit("surrender");
      setView("lobby");
    } else {
      // Single player goes home
      setView("home");
      setRoom(null);
      setChatMessages([]);
    }
  };

  const handleShowLeaderboard = () => {
    socket.emit("get_leaderboard");
    setIsLeaderboardOpen(true);
  };

  return (
    <div className="w-full min-h-screen bg-slate-900 font-sans text-neutral-100 selection:bg-teal-500/30">
      
      {/* View routing router */}
      {view === "home" && (
        <HomeView
          nickname={nickname}
          onEditNickname={handleEditNickname}
          onStartSinglePlayer={handleStartSinglePlayer}
          onOpenModeModal={() => setIsModeModalOpen(true)}
          onShowLeaderboard={handleShowLeaderboard}
          onShowTestGuide={() => setIsTestGuideOpen(true)}
        />
      )}

      {view === "lobby" && room && (
        <LobbyView
          room={room}
          myId={myId}
          onLeave={handleLeaveRoom}
          onSwapSeat={handleSwapSeat}
          onToggleReady={handleToggleReady}
          onStartGame={handleStartGame}
          onKickPlayer={handleKickPlayer}
          onTransferOwner={handleTransferOwner}
          chatMessages={chatMessages}
          onSendChat={handleSendChatMessage}
          onEnterSpectate={() => setView("game")}
          swapCooldownTimer={swapCooldownTimer}
          onProposeSwap={handleProposeSwap}
        />
      )}

      {view === "game" && (
        <GameView
          room={room || undefined}
          myId={myId || undefined}
          onExit={handleGameViewExit}
          onClickTile={(id) => socket.emit("click_tile", { id })}
          onUseUndo={() => socket.emit("use_undo")}
          onUseShuffle={() => socket.emit("use_shuffle")}
          onUseRemove={() => socket.emit("use_remove")}
          onUseTool={(toolName, targetId) => {
            socket.emit("use_tool", { toolName, targetId });
          }}
          onSurrender={() => socket.emit("surrender")}
          sabotageNotif={sabotageNotif}
          chatMessages={chatMessages}
          onSendChat={handleSendChatMessage}
        />
      )}

      {/* MODAL WINDOWS */}
      
      {/* 2. Mode select dialogue */}
      {isModeModalOpen && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="w-full max-w-sm bg-slate-900 border border-white/10 rounded-3xl p-6 relative select-none animate-in fade-in zoom-in-95 duration-150">
            <button
              onClick={() => setIsModeModalOpen(false)}
              className="absolute right-4 top-4 text-white/55 hover:text-white font-sans text-xl font-bold cursor-pointer transition-colors"
            >
              &times;
            </button>
            <div className="text-center mb-6">
              <span className="text-4xl text-teal-400">⚡</span>
              <h3 className="text-xl font-bold text-white mt-1">联机对战</h3>
              <p className="text-xs text-white/40 mt-1">创建私人房间邀请好友，或输入指定号一键对决</p>
            </div>
            <div className="space-y-3">
              <button
                onClick={() => setIsCreateModalOpen(true)}
                className="w-full py-3.5 bg-gradient-to-r from-teal-400 to-cyan-400 hover:from-teal-300 hover:to-cyan-300 text-slate-900 font-extrabold rounded-xl transition-all shadow-md cursor-pointer text-sm"
              >
                🛠️ 创建全新房间
              </button>
              <button
                onClick={() => setIsJoinModalOpen(true)}
                className="w-full py-3.5 bg-white/10 hover:bg-white/15 text-white font-semibold rounded-xl border border-white/5 transition-all cursor-pointer text-sm"
              >
                🚪 输入号码加入房间
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Create room ID window */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="w-full max-w-sm bg-slate-900 border border-white/10 rounded-3xl p-6 relative select-none">
            <button
              onClick={() => setIsCreateModalOpen(false)}
              className="absolute right-4 top-4 text-white/55 hover:text-white font-sans text-xl font-bold cursor-pointer transition-colors"
            >
              &times;
            </button>
            <div className="text-center mb-4">
              <h3 className="text-lg font-bold text-teal-400">房号生成</h3>
              <p className="text-[10px] text-white/30 mt-0.5">创建1-4个纯数字为准的代码，如 "1234"</p>
            </div>
            <input
              type="number"
              value={roomInput}
              onChange={(e) => setRoomInput(e.target.value.substring(0, 4))}
              placeholder="如：520"
              className="w-full bg-white/5 border border-white/10 text-white rounded-xl py-3 px-4 text-center font-mono font-bold text-lg mb-4 focus:outline-none focus:border-teal-400 focus:ring-1 focus:ring-teal-400/30"
            />
            <button
              onClick={handleCreateRoomSubmit}
              className="w-full py-3 bg-teal-400 hover:bg-teal-300 text-slate-900 font-extrabold rounded-xl text-xs transition-all shadow-md cursor-pointer"
            >
              确认并注册房间
            </button>
          </div>
        </div>
      )}

      {/* 4. Join room ID Window */}
      {isJoinModalOpen && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="w-full max-w-sm bg-slate-900 border border-white/10 rounded-3xl p-6 relative select-none">
            <button
              onClick={() => setIsJoinModalOpen(false)}
              className="absolute right-4 top-4 text-white/55 hover:text-white font-sans text-xl font-bold cursor-pointer"
            >
              &times;
            </button>
            <div className="text-center mb-4">
              <h3 className="text-lg font-bold text-cyan-400">进入房间</h3>
              <p className="text-[10px] text-white/30 mt-0.5">请输入擂友创建出的指定房号</p>
            </div>
            <input
              type="number"
              value={roomInput}
              onChange={(e) => setRoomInput(e.target.value.substring(0, 4))}
              placeholder="请输入 1-4 位房间编号"
              className="w-full bg-white/5 border border-white/10 text-white rounded-xl py-3 px-4 text-center font-mono font-bold text-lg mb-4 focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/30"
            />
            <button
              onClick={handleJoinRoomSubmit}
              className="w-full py-3 bg-cyan-400 hover:bg-cyan-300 text-slate-900 font-extrabold rounded-xl text-xs transition-all shadow-md cursor-pointer"
            >
              确认并极速入席
            </button>
          </div>
        </div>
      )}

      {/* Leaderboard Chart Modal */}
      <LeaderboardModal
        isOpen={isLeaderboardOpen}
        onClose={() => setIsLeaderboardOpen(false)}
        entries={leaderboard}
      />

      {/* Test Guide FAQ Modal */}
      <HowToTestModal
        isOpen={isTestGuideOpen}
        onClose={() => setIsTestGuideOpen(false)}
      />

      {/* 5. Custom Non-Blocking Toast Notification */}
      {toast && (
        <div className="fixed top-24 right-4 z-[9999] max-w-sm animate-in slide-in-from-top-4 duration-300 pointer-events-none">
          <div className={`px-4 py-3 rounded-xl shadow-2xl border text-sm font-semibold flex items-center gap-2.5 backdrop-blur-md
            ${
              toast.type === "error"
                ? "bg-rose-500/95 text-white border-rose-400/40 shadow-rose-950/20"
                : toast.type === "success"
                ? "bg-emerald-500/95 text-white border-emerald-400/40 shadow-emerald-950/20"
                : "bg-slate-800/95 text-cyan-300 border-cyan-500/30 shadow-slate-950/40"
            }
          `}>
            <span>{toast.type === "error" ? "⚠️" : toast.type === "success" ? "✨" : "ℹ️"}</span>
            <span className="flex-1 font-sans">{toast.message}</span>
          </div>
        </div>
      )}

      {/* 6. Custom Interactive Confirmation Modal (replaces browser confirm) */}
      {confirmDialog && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center z-[9998] p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-xs bg-slate-900 border border-white/15 rounded-3xl p-6 shadow-2xl text-center select-none animate-in zoom-in-95 duration-200">
            <span className="text-4xl text-sky-400">🚪</span>
            <h3 className="text-lg font-bold text-white mt-2">提示</h3>
            <p className="text-sm text-neutral-300 mt-2 leading-relaxed">
              {confirmDialog.message}
            </p>
            <div className="grid grid-cols-2 gap-3 mt-6">
              <button
                onClick={() => setConfirmDialog(null)}
                className="py-2.5 bg-white/10 hover:bg-white/15 text-white font-semibold rounded-xl text-xs transition-all border border-white/5 cursor-pointer"
              >
                取消
              </button>
              <button
                onClick={confirmDialog.onConfirm}
                className="py-2.5 bg-rose-500 hover:bg-rose-600 text-white font-extrabold rounded-xl text-xs transition-all shadow-md cursor-pointer"
              >
                确定退出
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 7. Custom Nickname Edition Window (replaces browser prompt) */}
      {isEditNicknameOpen && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center z-[9998] p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-sm bg-slate-900 border border-white/15 rounded-3xl p-6 shadow-2xl relative select-none animate-in zoom-in-95 duration-200">
            <button
              onClick={() => setIsEditNicknameOpen(false)}
              className="absolute right-4 top-4 text-white/55 hover:text-white font-sans text-xl font-bold cursor-pointer transition-colors"
            >
              &times;
            </button>
            <div className="text-center mb-4">
              <span className="text-4xl text-amber-400">✏️</span>
              <h3 className="text-lg font-bold text-white mt-1">修改名号</h3>
              <p className="text-[10px] text-white/40 mt-1">请输入您在对决时展示的名字（限制8个字以内）</p>
            </div>
            <input
              type="text"
              maxLength={8}
              value={editNicknameValue}
              onChange={(e) => setEditNicknameValue(e.target.value)}
              placeholder="起个威风的昵称..."
              className="w-full bg-white/5 border border-white/10 text-white rounded-xl py-3 px-4 text-center font-bold text-base mb-4 focus:outline-none focus:border-teal-400 focus:ring-1 focus:ring-teal-400/30 font-sans"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  handleSaveNickname(editNicknameValue);
                }
              }}
            />
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setIsEditNicknameOpen(false)}
                className="py-2.5 bg-white/10 hover:bg-white/15 text-white font-semibold rounded-xl text-xs transition-all cursor-pointer"
              >
                取消
              </button>
              <button
                onClick={() => handleSaveNickname(editNicknameValue)}
                className="py-2.5 bg-gradient-to-r from-teal-400 to-cyan-400 hover:from-teal-300 hover:to-cyan-300 text-slate-900 font-extrabold rounded-xl text-xs transition-all shadow-md cursor-pointer"
              >
                保存修改
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 8. Position swap proposal confirmation box */}
      {activeSwapProposal && (
        <div className="fixed bottom-6 right-6 z-[9999] max-w-sm w-full bg-slate-950/95 border border-amber-500/30 rounded-2xl p-4 shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-bottom-5 duration-300 select-none">
          <div className="flex items-center gap-3 mb-2">
            <span className="text-2xl animate-bounce">🔄</span>
            <div>
              <h4 className="text-sm font-extrabold text-amber-400 font-sans">
                请求交换座位
              </h4>
              <p className="text-[11px] text-neutral-300 mt-0.5 leading-relaxed">
                羊圈里的 <strong className="text-white">[{activeSwapProposal.requesterName}]</strong> 申请与你对调位置。
              </p>
            </div>
          </div>
          
          <div className="text-[10px] text-neutral-400 mb-3 bg-white/5 px-2 py-1.5 rounded leading-normal">
            提示：双方同意后将正式对调位置；5秒内未作答将自动拒绝。
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => {
                socket.emit("respond_swap", { requesterId: activeSwapProposal.requesterId, action: "accept" });
                setActiveSwapProposal(null);
                showToast("✨ 您已同意换座，位置已对调！", "success");
              }}
              className="flex-1 py-2 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-xs rounded-xl transition-all cursor-pointer shadow hover:shadow-emerald-500/10 active:scale-95"
            >
              ✅ 同意调换
            </button>
            <button
              onClick={() => {
                socket.emit("respond_swap", { requesterId: activeSwapProposal.requesterId, action: "decline" });
                setActiveSwapProposal(null);
                showToast("❌ 您已谢绝了此次座位交换。", "info");
              }}
              className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white font-bold text-xs rounded-xl transition-all cursor-pointer active:scale-95"
            >
              谢绝
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
