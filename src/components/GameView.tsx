import React, { useState, useEffect, useRef } from "react";
import { Tile, Player, Room } from "../types";
import { getDailyLayout } from "../utils/layoutGenerator";
import { 
  RotateCcw, 
  Shuffle, 
  Trash2, 
  Hourglass, 
  Flame, 
  ShieldAlert, 
  Ghost, 
  Unlock, 
  Lock as LockIcon, 
  HelpCircle,
  Sparkles
} from "lucide-react";

interface GameViewProps {
  room?: Room; // Undefined in Single Player
  myId?: string;
  onExit: (eliminatedCount: number, seconds: number) => void;
  // Socket triggers
  onClickTile: (id: number) => void;
  onUseUndo: () => void;
  onUseShuffle: () => void;
  onUseRemove: () => void;
  onUseTool: (toolName: string, targetId?: string) => void;
  onSurrender?: () => void;
  // Received notification
  sabotageNotif: { message: string; type: string } | null;
  // Chat Integration
  chatMessages: { nickname: string; message: string }[];
  onSendChat: (message: string) => void;
}

const TILE_SIZE = 72;
const HITBOX_GAP = 12;

export default function GameView({
  room,
  myId,
  onExit,
  onClickTile,
  onUseUndo,
  onUseShuffle,
  onUseRemove,
  onUseTool,
  onSurrender,
  sabotageNotif,
  chatMessages,
  onSendChat,
}: GameViewProps) {
  // Shared Local states (for offline single player fallback)
  const isMultiplayer = !!room && !!myId;

  // Custom surrender interactive confirmation modal
  const [showSurrenderConfirm, setShowSurrenderConfirm] = useState(false);

  // Optimistic multiplayer updates states
  const [optTiles, setOptTiles] = useState<Tile[] | null>(null);
  const [optSlots, setOptSlots] = useState<(Tile | null)[] | null>(null);
  
  // Single Player States (only active in offline mode)
  const [localTiles, setLocalTiles] = useState<Tile[]>([]);
  const [localSlots, setLocalSlots] = useState<(Tile | null)[]>(Array(7).fill(null));
  const [localHistory, setLocalHistory] = useState<{ tileId: number }[]>([]);
  const [localPropsCount, setLocalPropsCount] = useState({ undo: 1, shuffle: 1, remove: 1 });
  const [localGameOver, setLocalGameOver] = useState(false);
  const [localWinner, setLocalWinner] = useState(false);
  const [localTools, setLocalTools] = useState<string[]>([]);
  const [localFogActive, setLocalFogActive] = useState(false);
  const [localLockActive, setLocalLockActive] = useState(false);
  const [localEliminatedCount, setLocalEliminatedCount] = useState(0);

  // Time & Matching state
  const [seconds, setSeconds] = useState(0);

  // Generate local offline starting layouts on mount
  useEffect(() => {
    if (!isMultiplayer) {
      // Lazy generate random initial layout offline
      const allIcons = [
        { icon: "🍢", type: 1 }, { icon: "🌻", type: 2 },
        { icon: "🐑", type: 3 }, { icon: "🎀", type: 4 },
        { icon: "❤️", type: 5 }, { icon: "🍭", type: 6 },
        { icon: "🦄", type: 7 }, { icon: "🐂", type: 8 },
        { icon: "🍄", type: 9 }, { icon: "🍉", type: 10 },
        { icon: "🍋", type: 11 }, { icon: "🥑", type: 12 }
      ];
      const boardW = 860;
      const boardH = 680;
      const layoutPositions = getDailyLayout(TILE_SIZE, boardW, boardH);
      const totalTiles = Math.floor(layoutPositions.length / 3) * 3;
      const finalPositions = layoutPositions.slice(0, totalTiles);

      const iconGroups: { icon: string; type: number }[] = [];
      for (let i = 0; i < totalTiles / 3; i++) {
        iconGroups.push(allIcons[i % allIcons.length]);
      }
      iconGroups.sort(() => Math.random() - 0.5);

      const iconPool: ({ icon: string; type: number } | null)[] = new Array(totalTiles).fill(null);
      const windowSize = 30;
      iconGroups.forEach((iconData, groupIdx) => {
        for (let count = 0; count < 3; count++) {
          let placed = false;
          let attempt = 0;
          while (!placed && attempt < 100) {
            let targetIdx = groupIdx * 3 + Math.floor(Math.random() * windowSize);
            if (targetIdx >= totalTiles) targetIdx = totalTiles - 1;
            if (iconPool[targetIdx] === null) {
              iconPool[targetIdx] = iconData;
              placed = true;
            }
            attempt++;
          }
          if (!placed) {
            const nextEmpty = iconPool.findIndex((slot) => slot === null);
            if (nextEmpty !== -1) iconPool[nextEmpty] = iconData;
          }
        }
      });

      const computedTiles: Tile[] = finalPositions.map((pos, index) => ({
        id: index,
        x: pos.x,
        y: pos.y,
        zIndex: pos.zIndex,
        icon: iconPool[index] ? iconPool[index]!.icon : "🍢",
        type: iconPool[index] ? iconPool[index]!.type : 1,
        visible: true,
      }));

      setLocalTiles(computedTiles);
    }
  }, [isMultiplayer]);

  // General Timer Tick
  useEffect(() => {
    const timer = setInterval(() => {
      setSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Format Elapsed clock seconds
  const getClockString = () => {
    const min = Math.floor(seconds / 60);
    const sec = seconds % 60;
    return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  };

  // Determine actual board state depending on multiplayer or local training
  const currentMe: Player | null = isMultiplayer
    ? room?.players.find((p) => p.id === myId) || null
    : null;

  const opponentPlayer: Player | null = isMultiplayer
    ? room?.players.find((p) => p.id !== myId) || null
    : null;

  // Local state for spectating and targeting
  const [selectedSpectatePlayerId, setSelectedSpectatePlayerId] = useState<string | null>(null);
  const [showEndModal, setShowEndModal] = useState(true);
  const [selectedToolForTargeting, setSelectedToolForTargeting] = useState<string | null>(null);
  const [gameChatInp, setGameChatInp] = useState("");
  const gameChatContainerRef = useRef<HTMLDivElement>(null);

  // Are we currently spectating someone else?
  const isSpectatingMode = isMultiplayer && (
    (currentMe?.seatIndex !== undefined && currentMe.seatIndex >= 10) || 
    (currentMe?.gameOver === true && !showEndModal)
  );

  // Get list of active (playing) players in the room (seatIndex < 10)
  const activePlayers = isMultiplayer 
    ? room?.players.filter((p) => p.seatIndex < 10) || []
    : [];

  // Default selection for spectator: first playing or first player with index < 10
  useEffect(() => {
    if (isSpectatingMode && activePlayers.length > 0) {
      if (!selectedSpectatePlayerId || !activePlayers.some(p => p.id === selectedSpectatePlayerId)) {
        const stillPlaying = activePlayers.find(p => !p.gameOver);
        setSelectedSpectatePlayerId(stillPlaying ? stillPlaying.id : activePlayers[0].id);
      }
    }
  }, [isSpectatingMode, activePlayers, selectedSpectatePlayerId]);

  // If spectating, read targetPlayer; otherwise, read currentMe
  const targetPlayer = isSpectatingMode && selectedSpectatePlayerId
    ? room?.players.find((p) => p.id === selectedSpectatePlayerId) || null
    : null;

  const displayPlayer = isSpectatingMode && targetPlayer ? targetPlayer : currentMe;

  // Synchronize optimistic states with server authority
  useEffect(() => {
    if (isMultiplayer && displayPlayer) {
      setOptTiles(displayPlayer.tiles || []);
      setOptSlots(displayPlayer.slots || Array(7).fill(null));
    } else {
      setOptTiles(null);
      setOptSlots(null);
    }
  }, [displayPlayer?.tiles, displayPlayer?.slots, isMultiplayer]);

  const tiles = isMultiplayer ? (optTiles || displayPlayer?.tiles || []) : localTiles;
  const slots = isMultiplayer ? (optSlots || displayPlayer?.slots || Array(7).fill(null)) : localSlots;
  const propsCount = isMultiplayer ? displayPlayer?.props || { undo: 1, shuffle: 1, remove: 1 } : localPropsCount;
  const gameOver = isMultiplayer 
    ? (isSpectatingMode ? false : currentMe?.gameOver || false) 
    : localGameOver;
  const winner = isMultiplayer 
    ? (isSpectatingMode ? false : currentMe?.winner || false) 
    : localWinner;
  const tools = isMultiplayer ? displayPlayer?.tools || [] : localTools;
  const fogActive = isMultiplayer ? displayPlayer?.fogActive || false : localFogActive;
  const lockActive = isMultiplayer ? displayPlayer?.lockActive || false : localLockActive;
  const eliminatedCount = isMultiplayer ? displayPlayer?.eliminatedCount || 0 : localEliminatedCount;

  // Auto-scroll chat box
  useEffect(() => {
    if (gameChatContainerRef.current) {
      gameChatContainerRef.current.scrollTop = gameChatContainerRef.current.scrollHeight;
    }
  }, [chatMessages]);

  const handleGameChatSend = () => {
    if (gameChatInp.trim()) {
      onSendChat(gameChatInp.trim());
      setGameChatInp("");
    }
  };

  // Cover Detection mathematics
  const isCovered = (target: Tile) => {
    return tiles.some((other) => {
      if (!other.visible || other.id === target.id) return false;
      if (other.zIndex <= target.zIndex) return false;
      const dx = Math.abs(target.x - other.x);
      const dy = Math.abs(target.y - other.y);
      return dx < TILE_SIZE - HITBOX_GAP && dy < TILE_SIZE - HITBOX_GAP;
    });
  };

  // Local Offline clicks handler
  const handleLocalClickTile = (tid: number) => {
    if (gameOver) return;
    const tile = localTiles.find((t) => t.id === tid);
    if (!tile || !tile.visible || isCovered(tile)) return;

    const maxCap = localLockActive ? 6 : 7;
    let newSlots = localSlots.filter((s) => s !== null) as Tile[];
    if (newSlots.length >= maxCap) return;

    // Mutate state locally
    const updatedTiles = localTiles.map((t) => (t.id === tid ? { ...t, visible: false } : t));
    const newSlotTile = { ...tile, visible: false };

    let lastSameIdx = -1;
    for (let idx = newSlots.length - 1; idx >= 0; idx--) {
      if (newSlots[idx] && newSlots[idx].type === newSlotTile.type) {
        lastSameIdx = idx;
        break;
      }
    }
    if (lastSameIdx !== -1) {
      newSlots.splice(lastSameIdx + 1, 0, newSlotTile);
    } else {
      newSlots.push(newSlotTile);
    }

    // Eliminate triplets
    let matched = false;
    for (let i = 0; i <= newSlots.length - 3; i++) {
      if (
        newSlots[i].type === newSlots[i + 1].type &&
        newSlots[i + 1].type === newSlots[i + 2].type
      ) {
        newSlots.splice(i, 3);
        matched = true;
        break;
      }
    }

    if (matched) {
      setLocalHistory([]);
      setLocalEliminatedCount((prev) => prev + 3);
      // Simulated local tool generation
      const r = Math.random();
      if (r <= 0.05) {
        setLocalTools((prev) => [...prev, "chaos"]);
      } else if (r <= 0.5) {
        const tPool = ["fog", "lock", "add_tiles"];
        const pick = tPool[Math.floor(Math.random() * tPool.length)];
        setLocalTools((prev) => [...prev, pick]);
      }
    } else {
      setLocalHistory((prev) => [...prev, { tileId: tid }]);
    }

    const slotFill = Array(7).fill(null);
    newSlots.forEach((s, i) => {
      slotFill[i] = s;
    });

    setLocalTiles(updatedTiles);
    setLocalSlots(slotFill);

    // End match conditions
    if (newSlots.length >= maxCap) {
      setLocalGameOver(true);
      setLocalWinner(false);
    } else {
      const anyLeft = updatedTiles.some((t) => t.visible);
      const anyInTray = slotFill.some((s) => s !== null);
      if (!anyLeft && !anyInTray) {
        setLocalGameOver(true);
        setLocalWinner(true);
      }
    }
  };

  // Local Offline Undo
  const handleLocalUndo = () => {
    if (localHistory.length === 0 || localPropsCount.undo <= 0) return;
    const last = localHistory[localHistory.length - 1];
    const updatedTiles = localTiles.map((t) => (t.id === last.tileId ? { ...t, visible: true } : t));
    const currentSlotsList = localSlots.filter((s) => s !== null && s.id !== last.tileId);

    const slotFill = Array(7).fill(null);
    currentSlotsList.forEach((s, idx) => {
      slotFill[idx] = s;
    });

    setLocalTiles(updatedTiles);
    setLocalSlots(slotFill);
    setLocalHistory((prev) => prev.slice(0, -1));
    setLocalPropsCount((p) => ({ ...p, undo: p.undo - 1 }));
  };

  // Local Offline Shuffle
  const handleLocalShuffle = () => {
    if (localPropsCount.shuffle <= 0) return;
    const visibleOnes = localTiles.filter((t) => t.visible);
    if (visibleOnes.length === 0) return;

    const pairs = visibleOnes.map((t) => ({ icon: t.icon, type: t.type }));
    pairs.sort(() => Math.random() - 0.5);

    const updated = localTiles.map((t) => {
      if (t.visible) {
        const foundIdx = visibleOnes.findIndex((v) => v.id === t.id);
        return {
          ...t,
          icon: pairs[foundIdx].icon,
          type: pairs[foundIdx].type
        };
      }
      return t;
    });

    setLocalTiles(updated);
    setLocalPropsCount((p) => ({ ...p, shuffle: p.shuffle - 1 }));
  };

  // Local Offline Remove Out
  const handleLocalRemove = () => {
    if (localPropsCount.remove <= 0) return;
    const filled = localSlots.filter((s) => s !== null) as Tile[];
    if (filled.length === 0) return;

    const pulled = filled.splice(-3);
    const updatedTiles = [...localTiles];
    const cx = 860 / 2;
    const bY = 680 - TILE_SIZE * 1.8;

    pulled.forEach((slotTile, i) => {
      const idx = updatedTiles.findIndex((t) => t.id === slotTile.id);
      if (idx !== -1) {
        updatedTiles[idx].visible = true;
        updatedTiles[idx].x = cx + (i - (pulled.length - 1) / 2) * (TILE_SIZE * 1.1);
        updatedTiles[idx].y = bY;
        updatedTiles[idx].zIndex = 16000 + i;
      }
    });

    const slotFill = Array(7).fill(null);
    filled.forEach((s, idx) => {
      slotFill[idx] = s;
    });

    setLocalTiles(updatedTiles);
    setLocalSlots(slotFill);
    setLocalHistory([]);
    setLocalPropsCount((p) => ({ ...p, remove: p.remove - 1 }));
  };

  // Local Sabotage click
  const handleLocalToolClick = (tool: string) => {
    setLocalTools((prev) => prev.filter((t, i) => i !== prev.indexOf(tool)));
    if (tool === "chaos") {
      // Shuffles self
      const visibleOnes = localTiles.filter((t) => t.visible);
      const pairs = visibleOnes.map((t) => ({ icon: t.icon, type: t.type }));
      pairs.sort(() => Math.random() - 0.5);
      setLocalTiles((prev) => prev.map((t) => {
        if (t.visible) {
          const idx = visibleOnes.findIndex((v) => v.id === t.id);
          return { ...t, icon: pairs[idx].icon, type: pairs[idx].type };
        }
        return t;
      }));
    } else if (tool === "fog") {
      setLocalFogActive(true);
      setTimeout(() => setLocalFogActive(false), 5000);
    } else if (tool === "lock") {
      setLocalLockActive(true);
      setTimeout(() => setLocalLockActive(false), 5000);
    } else if (tool === "add_tiles") {
      // Drops 3 extra duplicate cards
      const randomType = Math.floor(Math.random() * 12) + 1;
      const randIcon = "🐑";
      const startId = localTiles.length + 999;
      const more: Tile[] = [];
      for (let i = 0; i < 3; i++) {
        more.push({
          id: startId + i,
          x: 860 / 2 + (i - 1) * 80,
          y: 680 - 180,
          zIndex: 19000 + i,
          icon: randIcon,
          type: randomType,
          visible: true
        });
      }
      setLocalTiles((prev) => [...prev, ...more]);
    }
  };

  // Handle Action selection
  const handleTileClickMain = (tid: number) => {
    if (isSpectatingMode) return;
    if (isMultiplayer) {
      // 1. Send socket event to backend immediately
      onClickTile(tid);

      // 2. Client-side optimistic update for 100% instantaneous, butter-smooth, responsive clicking experience
      if (optTiles && optSlots) {
        const tile = optTiles.find((t) => t.id === tid && t.visible);
        if (tile && !isCovered(tile)) {
          const maxCap = lockActive ? 6 : 7;
          let newSlots = optSlots.filter((s) => s !== null) as Tile[];

          if (newSlots.length < maxCap) {
            // Hide clicked tile locally immediately
            const updatedTiles = optTiles.map((t) => (t.id === tid ? { ...t, visible: false } : t));
            const newSlotTile = { ...tile, visible: false };

            // Spot the proper insertion coordinate position inside slot list
            let lastSameIdx = -1;
            for (let idx = newSlots.length - 1; idx >= 0; idx--) {
              if (newSlots[idx] && newSlots[idx].type === newSlotTile.type) {
                lastSameIdx = idx;
                break;
              }
            }
            if (lastSameIdx !== -1) {
              newSlots.splice(lastSameIdx + 1, 0, newSlotTile);
            } else {
              newSlots.push(newSlotTile);
            }

            // Triple triplet elimination check
            for (let i = 0; i <= newSlots.length - 3; i++) {
              if (
                newSlots[i].type === newSlots[i + 1].type &&
                newSlots[i + 1].type === newSlots[i + 2].type
              ) {
                newSlots.splice(i, 3);
                break;
              }
            }

            // Pad back with nulls to match 7 size
            const finalSlots = Array(7).fill(null);
            newSlots.forEach((s, idx) => {
              finalSlots[idx] = s;
            });

            setOptTiles(updatedTiles);
            setOptSlots(finalSlots);
          }
        }
      }
    } else {
      handleLocalClickTile(tid);
    }
  };

  const handleUndoMain = () => {
    if (isSpectatingMode) return;
    if (isMultiplayer) onUseUndo(); else handleLocalUndo();
  };

  const handleShuffleMain = () => {
    if (isSpectatingMode) return;
    if (isMultiplayer) onUseShuffle(); else handleLocalShuffle();
  };

  const handleRemoveMain = () => {
    if (isSpectatingMode) return;
    if (isMultiplayer) onUseRemove(); else handleLocalRemove();
  };

  const handleToolClickMain = (toolName: string) => {
    if (isSpectatingMode) return;
    if (isMultiplayer) {
      // If there are multiple active opponents playing, prompt target selection!
      const currentOpponents = room?.players.filter((p) => p.id !== myId && p.seatIndex < 10 && !p.gameOver) || [];
      if (currentOpponents.length > 1) {
        setSelectedToolForTargeting(toolName);
      } else {
        // Just one default playing opponent, cast directly
        onUseTool(toolName);
      }
    } else {
      handleLocalToolClick(toolName);
    }
  };

  // Utility labels for sabotage item description mapping
  const getToolMetadata = (tool: string) => {
    switch(tool) {
      case "fog":
        return { name: "迷雾阻碍", desc: "遮盖对手棋盘中心区域，阻挡视线 6 秒", color: "bg-neutral-800 border-neutral-700 hover:bg-neutral-700 text-white" };
      case "lock":
        return { name: "封阻锈链", desc: "锁死对方第 7 个凹槽，极限容错率 -1", color: "bg-red-800/80 border-red-7050 hover:bg-red-700 text-red-100" };
      case "add_tiles":
        return { name: "卡牌堆砌", desc: "瞬间往对方棋盘底部堆加 3 张重复卡牌", color: "bg-indigo-800 border-indigo-700 hover:bg-indigo-700 text-indigo-100" };
      case "chaos":
        return { name: "混沌打乱", desc: "立即深度打乱并重新洗匀洗牌对方全部已有明牌", color: "bg-amber-600/90 border-amber-500 hover:bg-amber-500 text-amber-50" };
      default:
        return { name: "未知法器", desc: "进行不可知的捣乱干扰", color: "bg-teal-500 text-white" };
    }
  };

  const handleExitWithStats = () => {
    if (isMultiplayer && !isSpectatingMode) {
      setShowSurrenderConfirm(true);
    } else {
      onExit(eliminatedCount, seconds);
    }
  };

  return (
    <div className="min-h-screen w-full bg-slate-900 flex flex-col justify-between py-4 select-none relative font-sans text-neutral-100 overflow-x-hidden">
      
      {/* Top statistics and status display bar */}
      <header className="max-w-7xl w-full mx-auto px-6 h-16 flex items-center justify-between bg-slate-900 border-b border-white/5 gap-4">
        <div className="flex items-center gap-4">
          <button
            onClick={handleExitWithStats}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-xs font-semibold rounded-xl border border-white/10 flex items-center gap-2 cursor-pointer transition-colors"
          >
            {isMultiplayer ? (isSpectatingMode ? "🚪 返回房间" : "🏳️ 发起投降") : "🏠 返回大厅"}
          </button>
          
          <div className="text-sm font-semibold flex items-center gap-1.5 text-indigo-300">
            {isMultiplayer 
              ? isSpectatingMode 
                ? "👁️ 实时转播观战中" 
                : "⚔️ 1v1 对决战场" 
              : "🧘 自主单人训练模式"}
          </div>
        </div>

        <div className="flex items-center gap-6">
          <div className="bg-slate-950/80 border border-white/5 rounded-full px-5 py-2 flex items-center gap-4 shadow-inner">
            <div className="flex items-center gap-1.5 text-xs text-neutral-400">
              <Hourglass className="w-3.5 h-3.5 text-teal-400 animate-spin duration-3000" />
              <span>计时: <strong className="text-white font-mono text-sm ml-1 select-all">{getClockString()}</strong></span>
            </div>

            {isMultiplayer && (
              <div className="h-4 w-[1px] bg-white/10" />
            )}

            {isMultiplayer && (
              <div className="flex items-center gap-1.5 text-xs text-neutral-400">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>已消: <strong className="text-amber-400 font-mono text-sm ml-1">{eliminatedCount}</strong></span>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Spectated player switching tabs (only visible when in spectator view mode) */}
      {isSpectatingMode && (
        <div className="max-w-7xl w-full mx-auto px-4 pt-4">
          <div className="w-full bg-slate-900 border border-white/10 rounded-2xl p-3 flex flex-wrap items-center gap-2 font-sans select-none shadow">
            <div className="text-[10px] font-bold text-amber-400 uppercase tracking-wider px-2 flex items-center gap-1">
              <span>📺 观战视角自由切回:</span>
            </div>
            <div className="flex flex-wrap gap-1.5 flex-1 select-none">
              {activePlayers.map((p) => {
                const isSelected = p.id === selectedSpectatePlayerId;
                return (
                  <button
                    key={p.id}
                    onClick={() => setSelectedSpectatePlayerId(p.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold select-none flex items-center gap-2 border transition-all cursor-pointer active:scale-95
                      ${
                        isSelected
                          ? "bg-amber-400 text-amber-950 border-amber-400 font-bold"
                          : "bg-white/5 text-neutral-300 border-white/5 hover:bg-white/10 hover:border-white/10"
                      }
                    `}
                  >
                    <span>🐏 {p.name} {p.id === myId ? "(你)" : ""}</span>
                    <span className={`text-[9px] px-1.5 py-0.2 rounded-full font-bold
                      ${
                        isSelected 
                          ? "bg-amber-955 text-amber-950 bg-amber-200" 
                          : "bg-white/10 text-neutral-400"
                      }
                    `}>
                      {p.gameOver 
                        ? p.winner ? "已胜出" : "已爆仓"
                        : `卡槽:${p.slots.filter(s => s !== null).length}/7`
                      }
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Main layout (Left toolbar + Middle board + Right opponent display) */}
      <div className="flex-1 max-w-7xl w-full mx-auto px-4 py-4 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        
        {/* LEFT COLUMN: Earned tactical tools panel (3 cols) */}
        <div className="lg:col-span-3 flex flex-col gap-4 bg-slate-950/40 border border-white/5 rounded-3xl p-5 shadow-2xl h-full">
          <div className="border-b border-white/10 pb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-teal-300 flex items-center gap-1.5">
              🔮 战术道具包
            </h3>
            <span className="text-[10px] bg-teal-400/10 text-teal-300 border border-teal-500/20 px-2 py-0.5 rounded-full font-bold">
              {tools.length} 个
            </span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-3 pr-1 max-h-[300px] lg:max-h-none scrollbar-thin">
            {tools.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-48 text-center text-xs text-neutral-500 gap-2">
                <HelpCircle className="w-8 h-8 text-neutral-600 stroke-1" />
                <p>每成功消除3张卡牌<br />50% 获得神秘捣乱道具<br />1% 获得《混沌》王牌</p>
              </div>
            ) : (
              tools.map((tool, idx) => {
                const meta = getToolMetadata(tool);
                return (
                  <button
                    key={idx}
                    onClick={() => handleToolClickMain(tool)}
                    className={`w-full text-left p-3.5 rounded-2xl border transition-all active:scale-95 cursor-pointer flex flex-col gap-1 shadow-lg ${meta.color}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold font-sans flex items-center gap-1">
                        {tool === "chaos" ? "🔥" : "📦"} {meta.name}
                      </span>
                      <span className="text-[9px] bg-white/20 text-white px-1.5 py-0.5 rounded-md font-bold">
                        点击向对方施放
                      </span>
                    </div>
                    <p className="text-[10px] leading-normal opacity-80">{meta.desc}</p>
                  </button>
                );
              })
            )}
          </div>

          <div className="bg-slate-900 border border-white/5 rounded-2xl p-3.5 text-xs text-neutral-400 space-y-2">
            <div className="font-bold text-neutral-300">⚔️ 法器大比拼:</div>
            <div className="text-[10px] leading-relaxed">
              获得的道具在此列，点击可瞬间对对方进行各种各样的<strong>阻挡或洗牌干扰</strong>，干扰属于广播互动，是夺冠核心诀窍！
            </div>
          </div>
        </div>

        {/* MIDDLE COLUMN: Dueling matching block (6 cols) */}
        <div className="lg:col-span-6 flex flex-col items-center justify-between bg-slate-950/30 border border-white/5 rounded-[36px] shadow-3xl p-6 relative min-h-[850px]">
          
          {/* Board of pile cards wrapper to lock layout geometry bounds */}
          <div className="w-full relative flex justify-center items-center h-[340px] xs:h-[390px] sm:h-[450px] md:h-[500px] lg:h-[480px] xl:h-[540px] 2xl:h-[600px] overflow-visible select-none my-[-3%] sm:my-0 z-10">
            <div 
              id="board"
              className="w-[860px] h-[680px] bg-slate-900/60 rounded-3xl border border-white/10 absolute overflow-hidden shadow-inner flex items-center justify-center transform scale-[0.38] xs:scale-[0.44] sm:scale-[0.52] md:scale-[0.59] lg:scale-[0.54] xl:scale-[0.65] 2xl:scale-[0.76] origin-center z-10 transition-transform duration-200"
              style={{ minWidth: "860px" }}
            >
              {tiles.filter(t => t.visible).length === 0 ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 select-none">
                  <span className="text-5xl animate-bounce">🎉</span>
                  <h3 className="text-xl font-bold text-teal-400">大获全胜！</h3>
                  <p className="text-xs text-neutral-400">已消除本局棋盘里的所有羊毛卡牌</p>
                </div>
              ) : (
                tiles.map((t) => {
                  if (!t.visible) return null;
                  const covered = isCovered(t);

                  return (
                    <div
                      key={t.id}
                      onClick={() => !covered && handleTileClickMain(t.id)}
                      style={{
                        left: `${t.x}px`,
                        top: `${t.y}px`,
                        zIndex: t.zIndex,
                      }}
                      className={`absolute w-[72px] h-[72px] bg-white text-slate-800 rounded-2xl flex items-center justify-center text-3xl font-bold select-none border border-neutral-300 transition-all shadow-md active:scale-90 duration-75
                        ${
                          covered
                            ? "brightness-50 grayscale bg-neutral-200 cursor-not-allowed border-neutral-400 shadow-sm"
                            : "hover:-translate-y-1 hover:shadow-lg hover:shadow-cyan-400/20 active:translate-y-0.5 cursor-pointer"
                        }
                      `}
                    >
                      {t.icon}
                    </div>
                  );
                })
              )}

              {/* Sabotage Layer: Fog Smoke Overlay blocker */}
              {fogActive && (
                <div className="absolute inset-x-8 inset-y-12 bg-neutral-950/80 backdrop-blur-md rounded-2xl flex flex-col items-center justify-center text-center p-6 border border-neutral-800 animate-pulse duration-2000 z-[99999]">
                  <Ghost className="w-16 h-16 text-neutral-400 stroke-1 mb-3 animate-bounce" />
                  <h4 className="text-xl font-extrabold text-neutral-100 uppercase tracking-widest font-sans">
                    🌫️ 迷雾蔽眼！
                  </h4>
                  <p className="text-xs text-neutral-400 max-w-sm mt-2 font-medium">
                    对方玩家使用“迷雾阻碍”遮蔽了您的整个盘面，迷雾将在数秒钟内自然随风飘退驱散...
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Tray bottom section containing 7 slots */}
          <div className="w-full max-w-[600px] flex flex-col items-center gap-4">
            
            {/* Tray Row container */}
            <div 
              id="slot-area"
              className="w-full h-24 bg-slate-900 border border-white/10 rounded-2xl flex justify-center items-center gap-2 px-4 shadow-inner relative"
            >
              {Array.from({ length: 7 }).map((_, i) => {
                const s = slots[i];
                // Locked slot check
                const isThisLocked = lockActive && i === 6;

                return (
                  <div
                    key={i}
                    className={`w-[66px] h-[76px] rounded-xl flex items-center justify-center text-3xl font-extrabold shadow-sm border border-dashed border-white/10 relative transition-all duration-300
                      ${s ? "bg-white text-slate-800 border-solid border-teal-500 scale-100" : "bg-white/5"}
                      ${isThisLocked ? "bg-rose-500/10 border-solid border-rose-500/40" : ""}
                    `}
                  >
                    {isThisLocked ? (
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-rose-400">
                        <LockIcon className="w-4 h-4" />
                        <span className="text-[7px] font-bold mt-0.5">LOCKED</span>
                      </div>
                    ) : s ? (
                      s.icon
                    ) : (
                      <span className="text-transparent font-sans">&nbsp;</span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Bottom active default Props (Undo, Shuffle, Remove) */}
            <div id="props-bar" className="w-full flex justify-between gap-4 select-none">
              <button
                onClick={handleUndoMain}
                disabled={propsCount.undo <= 0}
                className="flex-1 py-3 bg-white/5 hover:bg-white/10 text-white rounded-xl font-semibold border border-white/10 text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 disabled:opacity-20 disabled:cursor-not-allowed cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> 撤回 ({propsCount.undo})
              </button>

              <button
                onClick={handleShuffleMain}
                disabled={propsCount.shuffle <= 0}
                className="flex-1 py-3 bg-white/5 hover:bg-white/10 text-white rounded-xl font-semibold border border-white/10 text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 disabled:opacity-20 disabled:cursor-not-allowed cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" /> 洗牌 ({propsCount.shuffle})
              </button>

              <button
                onClick={handleRemoveMain}
                disabled={propsCount.remove <= 0}
                className="flex-1 py-3 bg-white/5 hover:bg-white/10 text-white rounded-xl font-semibold border border-white/10 text-xs flex items-center justify-center gap-1.5 transition-all active:scale-95 disabled:opacity-20 disabled:cursor-not-allowed cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> 移出 ({propsCount.remove})
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Competitor dynamic overview thumbnail panel (3 cols) */}
        <div className="lg:col-span-3 flex flex-col justify-between bg-slate-950/40 border border-white/5 rounded-3xl p-5 shadow-2xl h-full">
          <div>
            <div className="border-b border-white/10 pb-3 flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-teal-300 flex items-center gap-1.5">
                🥊 擂台对手状况
              </h3>
            </div>

            {opponentPlayer ? (
              <div className="space-y-4 font-sans">
                {/* Opponent head banner */}
                <div className="flex items-center gap-3 bg-white/5 p-3 rounded-2xl border border-white/5 shadow-md">
                  <span className="text-3xl">🐏</span>
                  <div>
                    <h4 className="font-bold text-white text-xs">{opponentPlayer.name}</h4>
                    <span className="text-[10px] text-teal-400 font-semibold block mt-0.5">
                      {opponentPlayer.gameOver
                        ? opponentPlayer.winner
                          ? "🌈 完赛 (胜出)"
                          : "💀 爆仓 (淘汰)"
                        : "⚔️ 斗志昂扬对决中..."}
                    </span>
                  </div>
                </div>

                <div className="space-y-3 pt-2">
                  <div className="flex justify-between items-center text-xs text-neutral-400">
                    <span>剩余未消卡片:</span>
                    <span className="text-white font-bold text-sm bg-slate-900 border border-white/5 px-2.5 py-0.5 rounded-lg">
                      {opponentPlayer.tiles ? opponentPlayer.tiles.filter(t => t.visible).length : 0} 张
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-xs text-neutral-400">
                    <span>对手卡槽饱合度:</span>
                    <span className="text-white font-bold text-sm">
                      {opponentPlayer.slots ? opponentPlayer.slots.filter(s => s !== null).length : 0} / 7
                    </span>
                  </div>

                  {/* Tray visualization miniature */}
                  <div className="flex gap-1 bg-slate-900 border border-white/5 px-3 py-1.5 rounded-xl justify-center">
                    {Array.from({ length: 7 }).map((_, i) => {
                      const s = opponentPlayer.slots && opponentPlayer.slots[i];
                      return (
                        <div
                          key={i}
                          className={`w-4 h-4 rounded-sm border ${s ? "bg-teal-400 border-teal-500" : "bg-transparent border-dashed border-white/10"}`}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-20 text-center gap-3">
                <LockIcon className="w-10 h-10 text-neutral-700 stroke-1" />
                <p className="text-xs text-neutral-500">
                  当前处于单机练习<br />联机对战进入后<br />对手看板与消除进程将即时映射在此
                </p>
              </div>
            )}
          </div>

          <div className="mt-4 flex-1 flex flex-col justify-end gap-3 min-h-[300px]">
            {isMultiplayer && (
              <div className="text-[10px] text-amber-300 flex items-center gap-1.5 bg-amber-400/5 border border-amber-500/10 p-3 rounded-2xl leading-normal">
                <ShieldAlert className="w-3.5 h-3.5 flex-shrink-0" />
                <div>
                  <strong>高能竞技提示:</strong> 每组3个相同消除能促发道具随机生成！当对手卡槽已满过半时，给他扔一个<strong>“锈链封锁”</strong>或<strong>“混沌洗牌”</strong>效果尤佳！
                </div>
              </div>
            )}

            {/* Live Battlefield Chat Panel (Multplayer game/spectator only) */}
            {isMultiplayer && (
              <div className="flex flex-col gap-2 bg-slate-900/60 border border-white/10 rounded-2xl p-3 shadow-inner h-[240px] font-sans">
                <div className="border-b border-white/5 pb-1 flex items-center justify-between">
                  <span className="text-xs font-bold text-indigo-300 flex items-center gap-1">💬 战场联机吐槽聊天</span>
                  <span className="text-[9px] text-white/40">吐槽互动</span>
                </div>
                
                {/* Messages */}
                <div 
                  ref={gameChatContainerRef}
                  className="flex-1 overflow-y-auto space-y-1.5 px-0.5 pr-2.5 text-[11px] leading-relaxed scrollbar-thin overflow-x-hidden max-h-[140px]"
                >
                  {chatMessages.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-center text-neutral-500 text-[10px] py-10">
                      暂无聊天，快发出一句消息助力战友吧！
                    </div>
                  ) : (
                    chatMessages.map((msg, idx) => (
                      <div key={idx} className="break-all">
                        <span className="text-teal-300 font-bold mr-1">{msg.nickname}:</span>
                        <span className="text-white/90">{msg.message}</span>
                      </div>
                    ))
                  )}
                </div>

                {/* Input */}
                <div className="flex gap-1.5 mt-1 select-all">
                  <input
                    type="text"
                    value={gameChatInp}
                    onChange={(e) => setGameChatInp(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        handleGameChatSend();
                      }
                    }}
                    placeholder="吐槽聊天..."
                    className="flex-1 text-[11px] bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-white placeholder-white/30 focus:outline-none focus:border-indigo-400"
                  />
                  <button
                    onClick={handleGameChatSend}
                    className="px-3 py-1 bg-indigo-500 hover:bg-indigo-600 text-[10px] font-bold rounded-lg shadow cursor-pointer text-white shrink-0 active:scale-95 transition-all w-auto"
                  >
                    发送
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Global Bottom Status Event alerts */}
      {sabotageNotif && (
        <div className="fixed bottom-6 right-6 max-w-sm bg-neutral-900 border-2 border-red-500 rounded-2xl shadow-2xl p-4 flex items-start gap-3 z-[99999] animate-in slide-in-from-right duration-300">
          <ShieldAlert className="w-5 h-5 text-red-500 flex-shrink-0" />
          <div className="font-sans text-xs">
            <h5 className="font-bold text-red-400 tracking-wide">⚠️ 受难警报！遭受干扰</h5>
            <p className="text-neutral-300 mt-1">{sabotageNotif.message}</p>
          </div>
        </div>
      )}

      {/* End of game results modal screen */}
      {gameOver && showEndModal && (
        <div className="fixed inset-0 bg-neutral-950/80 backdrop-blur-md flex items-center justify-center z-[999999] p-4 select-none animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-white text-slate-800 rounded-3xl p-8 text-center shadow-3xl flex flex-col items-center animate-in zoom-in-95 duration-200">
            <div className="text-6xl mb-4 animate-bounce">
              {winner ? "👑" : "💥"}
            </div>
            
            <h3 className="text-3xl font-extrabold text-neutral-800 font-sans tracking-tight">
              {winner ? "恭喜通关，牧洋成功！" : "草垛饱合，游戏结束！"}
            </h3>
            
            <p className="text-xs text-neutral-500 mt-2 max-w-xs leading-relaxed">
              {winner
                ? "您以超凡卓绝的反应成功消除了整个盘里的全部羊群，赢取了这一无上荣光！"
                : "您的7格食草斗篷卡槽溢出，遗憾爆仓结案。胜败乃兵家常事，快整顿旗鼓重来战一决雄风！"}
            </p>

            <div className="mt-8 w-full flex flex-col gap-2">
              <button
                onClick={handleExitWithStats}
                className={`w-full py-3.5 font-bold shadow-lg text-sm rounded-xl transition-all cursor-pointer select-none active:scale-95 text-white
                  ${
                    winner
                      ? "bg-teal-500 hover:bg-teal-600 shadow-teal-500/20"
                      : "bg-indigo-600 hover:bg-indigo-700 shadow-indigo-500/20"
                  }
                `}
              >
                {isMultiplayer ? "🚪 返回房间大厅" : "返回主大厅"}
              </button>

              {isMultiplayer && (
                <button
                  onClick={() => setShowEndModal(false)}
                  className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 border border-neutral-300 text-slate-700 text-xs font-semibold rounded-xl transition-all cursor-pointer active:scale-95"
                >
                  📺 留在此处观战其他选手
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Target Selection Modal popup */}
      {selectedToolForTargeting && (
        <div className="fixed inset-0 bg-neutral-950/80 backdrop-blur-sm flex items-center justify-center z-[999999] p-4 select-none animate-in fade-in duration-200">
          <div className="w-full max-w-sm bg-slate-900 border border-teal-500/30 rounded-2xl p-6 text-center shadow-2xl font-sans">
            <h4 className="text-sm font-bold text-teal-400 mb-1 flex items-center justify-center gap-1.5">
              🎯 选择施放干扰目标
            </h4>
            <p className="text-[10px] text-white/55 mb-4">
              您将对目标施放「{getToolMetadata(selectedToolForTargeting).name}」
            </p>
            
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {room?.players
                .filter((p) => p.id !== myId && p.seatIndex < 10 && !p.gameOver)
                .map((p) => (
                  <button
                    key={p.id}
                    onClick={() => {
                      onUseTool(selectedToolForTargeting, p.id);
                      setSelectedToolForTargeting(null);
                    }}
                    className="w-full py-2 px-3.5 bg-slate-850 hover:bg-slate-800 hover:border-teal-400 border border-white/5 rounded-xl text-xs font-semibold flex items-center justify-between text-white transition-all active:scale-95 cursor-pointer"
                  >
                    <span>🐑 {p.name}</span>
                    <span className="text-[9px] text-teal-400 font-mono">
                      卡槽: {p.slots.filter(s => s !== null).length}/7 | 剩 {p.tiles.filter(t => t.visible).length} 张
                    </span>
                  </button>
                ))
              }
              {room?.players.filter((p) => p.id !== myId && p.seatIndex < 10 && !p.gameOver).length === 0 && (
                <div className="py-6 text-xs text-neutral-500">
                  当前暂无正在对决的可选对象
                </div>
              )}
            </div>
            
            <button
              onClick={() => setSelectedToolForTargeting(null)}
              className="mt-4 w-full py-2 bg-slate-800 hover:bg-slate-750 text-neutral-400 text-xs font-medium rounded-lg border border-white/10 transition-colors cursor-pointer"
            >
              取消
            </button>
          </div>
        </div>
      )}

      {/* Custom Surrender Confirm Dialogue Modal */}
      {showSurrenderConfirm && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-[999999] p-4 select-none animate-in fade-in duration-200">
          <div className="w-full max-w-sm bg-slate-900 border border-white/10 text-white rounded-3xl p-6 text-center shadow-3xl flex flex-col items-center animate-in zoom-in-95 duration-200 font-sans">
            <div className="text-5xl mb-3 animate-pulse">🏳️</div>
            <h4 className="text-lg font-bold text-neutral-100">确认发起投降？</h4>
            <p className="text-xs text-neutral-400 mt-2 leading-relaxed px-2">
              投降后您将被宣布爆仓战败。其他正在对决的选手依然在拼搏，您投降后将<b>立即无缝进入实时观战画面</b>。
            </p>
            <div className="mt-6 w-full flex flex-col gap-2">
              <button
                onClick={() => {
                  setShowSurrenderConfirm(false);
                  if (onSurrender) {
                    onSurrender();
                  }
                  setShowEndModal(false);
                }}
                className="w-full py-3 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl active:scale-95 transition-all cursor-pointer shadow-lg shadow-rose-600/10"
              >
                确认投降并实时观战
              </button>
              <button
                onClick={() => setShowSurrenderConfirm(false)}
                className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-neutral-300 text-xs font-semibold rounded-xl border border-white/5 active:scale-95 transition-all cursor-pointer"
              >
                继续顽强战斗
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
