import express from "express";
import http from "http";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { Server as SocketIOServer } from "socket.io";
import { getDailyLayout } from "./src/utils/layoutGenerator";
import { Tile, Player, Room, LeaderboardEntry } from "./src/types";

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const io = new SocketIOServer(server, {
    cors: { origin: "*" },
  });

  const PORT = 3000;

  // In-memory Room State
  const rooms: Record<string, Room> = {};
  const swapCooldowns = new Map<string, number>(); // player.id => expires timestamp

  // Leaderboard State (Pre-filled with realistic high scores for immediate aesthetic value)
  let leaderboard: LeaderboardEntry[] = [

  ];

  const allIcons = [
    { icon: "🍢", type: 1 },
    { icon: "🌻", type: 2 },
    { icon: "🐑", type: 3 },
    { icon: "🎀", type: 4 },
    { icon: "❤️", type: 5 },
    { icon: "🍭", type: 6 },
    { icon: "🦄", type: 7 },
    { icon: "🐂", type: 8 },
    { icon: "🍄", type: 9 },
    { icon: "🍉", type: 10 },
    { icon: "🍋", type: 11 },
    { icon: "🥑", type: 12 },
  ];

  // Helper: Generates identical layout & card configuration
  function generateInitialTiles(): Tile[] {
    const TILE_SIZE = 72;
    const BOARD_W = 860;
    const BOARD_H = 680;
    const layoutPositions = getDailyLayout(TILE_SIZE, BOARD_W, BOARD_H);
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

    const tiles: Tile[] = finalPositions.map((pos, index) => ({
      id: index,
      x: pos.x,
      y: pos.y,
      zIndex: pos.zIndex,
      icon: iconPool[index] ? iconPool[index]!.icon : "🍢",
      type: iconPool[index] ? iconPool[index]!.type : 1,
      visible: true,
    }));

    return tiles;
  };

  // Helper: Resets a single player's board copying the templates
  function createPlayerBoard(player: Player, initialTiles: Tile[]) {
    player.tiles = JSON.parse(JSON.stringify(initialTiles));
    player.slots = Array(7).fill(null);
    player.history = [];
    player.props = { undo: 1, shuffle: 1, remove: 1 };
    player.tools = [];
    player.gameOver = false;
    player.winner = false;
    player.fogActive = false;
    player.lockActive = false;
    player.lastOp = null;
    player.eliminatedCount = 0;
  }

  // Cover check logic
  function isStrictlyCovered(target: Tile, allTiles: Tile[]) {
    const TILE_SIZE = 72;
    const HITBOX_GAP = 12;
    return allTiles.some((other) => {
      if (!other.visible || other.id === target.id) return false;
      if (other.zIndex <= target.zIndex) return false;
      const dx = Math.abs(target.x - other.x);
      const dy = Math.abs(target.y - other.y);
      return dx < TILE_SIZE - HITBOX_GAP && dy < TILE_SIZE - HITBOX_GAP;
    });
  }

  // Core game over check and room updates
  function checkCoreOpponentsFinish(room: Room, io: any) {
    if (!room.gameActive) return;

    // Active players sitting in the game (seatIndex < 10)
    const activeCompetitors = room.players.filter(p => p.seatIndex < 10);
    if (activeCompetitors.length === 0) return;

    // Checking if actually ALL competitors are finished (all gameOvers)
    const allFinished = activeCompetitors.every(p => p.gameOver);
    if (allFinished) {
      room.gameActive = false;

      // Determine actual winners or highest clearing count players
      const officialWinners = activeCompetitors.filter(p => p.winner);
      let winnerNames = "";

      if (officialWinners.length > 0) {
        winnerNames = officialWinners.map(p => `[${p.name}]`).join("、");
        io.to(room.id).emit("chat_broadcast", {
          nickname: "⚔️ 战场广播",
          message: `👑 战局全部结束！勇士 ${winnerNames} 成功通关，主场大获全胜！🏆`
        });
      } else {
        // Find highest eliminated count
        let maxCount = -1;
        let bestPlayers: Player[] = [];
        activeCompetitors.forEach(p => {
          if (p.eliminatedCount > maxCount) {
            maxCount = p.eliminatedCount;
            bestPlayers = [p];
          } else if (p.eliminatedCount === maxCount) {
            bestPlayers.push(p);
          }
        });

        winnerNames = bestPlayers.map(p => `[${p.name}]`).join("、");
        io.to(room.id).emit("chat_broadcast", {
          nickname: "⚔️ 战场广播",
          message: `📢 对决全部结束！由于本局所有人均告溢出，消除数最高 (${maxCount}个) 的选手 ${winnerNames} 荣登本场第一！⭐`
        });
      }

      // Bring back players to unready lobby state
      room.players.forEach(p => {
        p.isReady = false;
        p.gameOver = false;
        p.winner = false;
        p.tiles = [];
        p.slots = Array(7).fill(null);
        p.history = [];
        p.tools = [];
        p.fogActive = false;
        p.lockActive = false;
      });
      io.to(room.id).emit("room_state", room);
      io.to(room.id).emit("chat_broadcast", {
        nickname: "📢 房管助理",
        message: "战局全部结束结算完成，对决房间状态已转入空闲，各位勇士可以再次准备战斗啦！"
      });
    }
  }

  // Socket communication handler
  io.on("connection", (socket) => {
    let currentRoomId: string | null = null;
    let myPlayerId = socket.id;

    // A. Room Matchmaking & Seat Sync
    socket.on("create_room", ({ roomId, nickname }) => {
      if (rooms[roomId]) {
        socket.emit("error_msg", "房间号已被占用！");
        return;
      }

      const firstPlayer: Player = {
        id: myPlayerId,
        name: nickname || "博主1",
        seatIndex: 0,
        isReady: false,
        eliminatedCount: 0,
        tiles: [],
        slots: Array(7).fill(null),
        history: [],
        props: { undo: 1, shuffle: 1, remove: 1 },
        tools: [],
        gameOver: false,
        winner: false,
        fogActive: false,
        lockActive: false,
        lastOp: null,
      };

      rooms[roomId] = {
        id: roomId,
        players: [firstPlayer],
        ownerId: myPlayerId,
        gameActive: false,
        initialTiles: [],
      };

      currentRoomId = roomId;
      socket.join(roomId);
      socket.emit("room_state", rooms[roomId]);
    });

    socket.on("join_room", ({ roomId, nickname }) => {
      const room = rooms[roomId];
      if (!room) {
        socket.emit("error_msg", "房间不存在！");
        return;
      }
      if (room.players.length >= 14) {
        socket.emit("error_msg", "该房间人数已满！");
        return;
      }
      if (room.gameActive) {
        socket.emit("error_msg", "游戏正在进行中，无法加入！");
        return;
      }

      // Find first empty seat
      const usedSeats = room.players.map((p) => p.seatIndex);
      let firstEmpty = 0;
      for (let i = 0; i < 14; i++) {
        if (!usedSeats.includes(i)) {
          firstEmpty = i;
          break;
        }
      }

      const newPlayer: Player = {
        id: myPlayerId,
        name: nickname || `游客${Math.floor(Math.random() * 900) + 100}`,
        seatIndex: firstEmpty,
        isReady: false,
        eliminatedCount: 0,
        tiles: [],
        slots: Array(7).fill(null),
        history: [],
        props: { undo: 1, shuffle: 1, remove: 1 },
        tools: [],
        gameOver: false,
        winner: false,
        fogActive: false,
        lockActive: false,
        lastOp: null,
      };

      room.players.push(newPlayer);
      currentRoomId = roomId;
      socket.join(roomId);

      io.to(roomId).emit("room_state", room);
    });

    // Seat index mutation (fixed lag by performing authority logic on server)
    socket.on("swap_seat", ({ seatIndex }) => {
      if (!currentRoomId || !rooms[currentRoomId]) return;
      const room = rooms[currentRoomId];
      if (room.gameActive) return;

      const seatOccupied = room.players.some((p) => p.seatIndex === seatIndex);
      if (!seatOccupied) {
        const player = room.players.find((p) => p.id === myPlayerId);
        if (player) {
          player.seatIndex = seatIndex;
          io.to(currentRoomId).emit("room_state", room);
        }
      }
    });

    // Ready trigger
    socket.on("toggle_ready", () => {
      if (!currentRoomId || !rooms[currentRoomId]) return;
      const room = rooms[currentRoomId];
      if (room.gameActive) return;

      const player = room.players.find((p) => p.id === myPlayerId);
      if (player && player.id !== room.ownerId) {
        player.isReady = !player.isReady;
        io.to(currentRoomId).emit("room_state", room);
      }
    });

    // Kick player
    socket.on("kick_player", ({ targetId }) => {
      if (!currentRoomId || !rooms[currentRoomId]) return;
      const room = rooms[currentRoomId];
      if (room.ownerId !== myPlayerId) return;

      room.players = room.players.filter((p) => p.id !== targetId);
      io.to(currentRoomId).emit("room_state", room);
      io.to(targetId).emit("kicked_out");
    });

    // Transfer Owner
    socket.on("transfer_owner", ({ targetId }) => {
      if (!currentRoomId || !rooms[currentRoomId]) return;
      const room = rooms[currentRoomId];
      if (room.ownerId !== myPlayerId) return;

      room.ownerId = targetId;
      io.to(currentRoomId).emit("room_state", room);
    });

    // Propose matching seats swapping protocol
    socket.on("propose_swap", ({ targetPlayerId }) => {
      if (!currentRoomId || !rooms[currentRoomId]) return;
      const room = rooms[currentRoomId];
      if (room.gameActive) return;

      const playerA = room.players.find(p => p.id === myPlayerId);
      const playerB = room.players.find(p => p.id === targetPlayerId);

      if (!playerA || !playerB) return;

      // Check seat cooldown clock limits
      const now = Date.now();
      const expiresA = swapCooldowns.get(myPlayerId) || 0;
      const expiresB = swapCooldowns.get(targetPlayerId) || 0;

      if (expiresA > now) {
        socket.emit("error_msg", `⚠️ 您当前处于座舱交换冷却中，请等待 ${Math.ceil((expiresA - now) / 1000)} 秒。`);
        return;
      }
      if (expiresB > now) {
        socket.emit("error_msg", `⚠️ 对手玩家正处于换座冷却中，暂不接受邀请。`);
        return;
      }

      // Propagate down to target player B
      io.to(targetPlayerId).emit("recv_swap_proposal", {
        requesterId: playerA.id,
        requesterName: playerA.name
      });

      // Show system announcements alerts inside room chats
      io.to(currentRoomId).emit("chat_broadcast", {
        nickname: "📢 系统广播",
        message: `玩家 [${playerA.name}] 申请与 [${playerB.name}] 交换位置，等待对方回应...`
      });
    });

    // Respond action response
    socket.on("respond_swap", ({ requesterId, action }) => {
      if (!currentRoomId || !rooms[currentRoomId]) return;
      const room = rooms[currentRoomId];
      if (room.gameActive) return;

      const playerA = room.players.find(p => p.id === requesterId); // Requester
      const playerB = room.players.find(p => p.id === myPlayerId);  // Responder

      if (!playerA || !playerB) return;

      if (action === "accept") {
        const now = Date.now();
        const expiresA = swapCooldowns.get(playerA.id) || 0;
        const expiresB = swapCooldowns.get(playerB.id) || 0;

        if (expiresA > now || expiresB > now) {
          socket.emit("error_msg", "⚠️ 交换失败，有玩家已经提前进入换座冷却锁中。");
          return;
        }

        // SWAP SEAT INDEXES
        const sIdxA = playerA.seatIndex;
        const sIdxB = playerB.seatIndex;
        playerA.seatIndex = sIdxB;
        playerB.seatIndex = sIdxA;

        // Sync cooling lock states: 5 seconds
        const blockEnds = Date.now() + 5000;
        swapCooldowns.set(playerA.id, blockEnds);
        swapCooldowns.set(playerB.id, blockEnds);

        // Notify cooling times to individuals clients
        io.to(playerA.id).emit("swap_cooldown", { duration: 5 });
        io.to(playerB.id).emit("swap_cooldown", { duration: 5 });

        io.to(currentRoomId).emit("room_state", room);
        io.to(currentRoomId).emit("chat_broadcast", {
          nickname: "📢 系统广播",
          message: `✨ [${playerA.name}] 与 [${playerB.name}] 的座位对换已获批准！双方开始 5 秒换位冷却锁。`
        });
      } else {
        // Declined / timeout
        // Requester gets 5 seconds cooling penalty
        swapCooldowns.set(playerA.id, Date.now() + 5000);
        io.to(playerA.id).emit("swap_cooldown", { duration: 5 });

        io.to(playerA.id).emit("error_msg", `❌ 对方拒绝或换座超时无响应，换位未通过。您进入 5 秒发起冷却。`);

        io.to(currentRoomId).emit("chat_broadcast", {
          nickname: "📢 系统广播",
          message: `提示：[${playerA.name}] 向 [${playerB.name}] 发起的换位申请在 5 秒内遭到拒绝或超时拒绝。`
        });
      }
    });

    // Leave room
    socket.on("leave_room", () => {
      if (!currentRoomId || !rooms[currentRoomId]) return;
      const room = rooms[currentRoomId];
      const oldRoomId = currentRoomId;

      // Check if the leaving player was actively fighting inside a game
      const wasCompetitor = room.players.some((p) => p.id === myPlayerId && p.seatIndex < 10);

      room.players = room.players.filter((p) => p.id !== myPlayerId);

      socket.leave(oldRoomId);
      currentRoomId = null;

      if (room.players.length === 0) {
        delete rooms[oldRoomId];
      } else {
        if (room.ownerId === myPlayerId) {
          // Elect new owner (lowest seat index first)
          const sorted = [...room.players].sort((a, b) => a.seatIndex - b.seatIndex);
          room.ownerId = sorted[0].id;
        }
        io.to(oldRoomId).emit("room_state", room);

        if (wasCompetitor && room.gameActive) {
          checkCoreOpponentsFinish(room, io);
        }
      }
    });

    // Surrender match
    socket.on("surrender", () => {
      if (!currentRoomId || !rooms[currentRoomId]) return;
      const room = rooms[currentRoomId];
      const player = room.players.find((p) => p.id === myPlayerId);
      if (player) {
        player.gameOver = true;
        player.winner = false;
        socket.emit("player_finished", { outcome: "lose" });
        io.to(currentRoomId).emit("game_state", room);
        
        // Execute automatic win/lose seat matching
        checkCoreOpponentsFinish(room, io);
      }
    });

    // Reset game and return to lobby
    socket.on("end_game", () => {
      if (!currentRoomId || !rooms[currentRoomId]) return;
      const room = rooms[currentRoomId];
      if (room.ownerId !== myPlayerId) return;

      room.gameActive = false;
      room.initialTiles = [];
      room.players.forEach((player) => {
        player.isReady = false;
        player.gameOver = false;
        player.winner = false;
        player.tiles = [];
        player.slots = Array(7).fill(null);
        player.history = [];
        player.tools = [];
        player.fogActive = false;
        player.lockActive = false;
        player.eliminatedCount = 0;
        player.isSpectator = player.seatIndex >= 10;
      });

      io.to(currentRoomId).emit("room_state", room);
    });

    // Start Game - Map Synchronisation Ensure Complete Align
    socket.on("start_game", () => {
      if (!currentRoomId || !rooms[currentRoomId]) return;
      const room = rooms[currentRoomId];
      if (room.ownerId !== myPlayerId) return;

      // Ensure everyone is ready except owner (ignore spectators)
      const nonOwnerReady = room.players
        .filter((p) => p.id !== room.ownerId && p.seatIndex < 10)
        .every((p) => p.isReady);

      const activePlayersCount = room.players.filter((p) => p.seatIndex < 10).length;

      if (!nonOwnerReady && activePlayersCount > 1) {
        socket.emit("error_msg", "有选手准备未就绪！");
        return;
      }

      // Generate exact identical starting template for equal duel
      room.initialTiles = generateInitialTiles();
      room.gameActive = true;

      room.players.forEach((player) => {
        if (player.seatIndex < 10) {
          createPlayerBoard(player, room.initialTiles);
          player.isSpectator = false;
        } else {
          // Reset spectator stats so they have empty boards
          player.isSpectator = true;
          player.tiles = [];
          player.slots = Array(7).fill(null);
          player.history = [];
          player.tools = [];
          player.gameOver = true; // Spectators have finished immediately
          player.winner = false;
          player.eliminatedCount = 0;
        }
      });

      io.to(currentRoomId).emit("game_started", room);
    });

    // B. Gameplay Operations
    socket.on("click_tile", ({ id }) => {
      if (!currentRoomId || !rooms[currentRoomId]) return;
      const room = rooms[currentRoomId];
      if (!room.gameActive) return;

      const player = room.players.find((p) => p.id === myPlayerId);
      if (!player || player.gameOver) return;

      const tile = player.tiles.find((t) => t.id === id && t.visible);
      if (!tile || isStrictlyCovered(tile, player.tiles)) return;

      // Lock Active Constraint
      const maxSlots = player.lockActive ? 6 : 7;
      let currentSlots = player.slots.filter((s) => s !== null);
      if (currentSlots.length >= maxSlots) return;

      tile.visible = false;
      const newSlotTile: Tile = { ...tile };

      // Append slot logic (sort identically)
      let lastSameIndex = -1;
      for (let idx = currentSlots.length - 1; idx >= 0; idx--) {
        if (currentSlots[idx] && currentSlots[idx]!.type === newSlotTile.type) {
          lastSameIndex = idx;
          break;
        }
      }
      if (lastSameIndex !== -1) {
        currentSlots.splice(lastSameIndex + 1, 0, newSlotTile);
      } else {
        currentSlots.push(newSlotTile);
      }

      // Triple Check
      let eliminated = false;
      for (let i = 0; i <= currentSlots.length - 3; i++) {
        if (
          currentSlots[i] && currentSlots[i + 1] && currentSlots[i + 2] &&
          currentSlots[i].type === currentSlots[i + 1].type &&
          currentSlots[i + 1].type === currentSlots[i + 2].type
        ) {
          currentSlots.splice(i, 3);
          eliminated = true;
          player.eliminatedCount += 3;
          break;
        }
      }

      // Tracking matching operations history
      if (eliminated) {
        player.history = []; // Clear current history upon match

        // Probability check: 50% mysterious tool, 1% chaos tool
        const roll = Math.random();
        if (roll <= 0.0125) {
          player.tools.push("chaos");
          io.to(player.id).emit("tool_acquired", { tool: "chaos" });
        } else if (roll <= 0.5125) {
          const sPool = ["fog", "lock", "add_tiles"];
          const chosen = sPool[Math.floor(Math.random() * sPool.length)];
          player.tools.push(chosen);
          io.to(player.id).emit("tool_acquired", { tool: chosen });
        }
      } else {
        player.history.push({ tileId: id });
      }

      player.slots = Array(7).fill(null);
      currentSlots.forEach((s, idx) => {
        player.slots[idx] = s;
      });

      // GameOver conditions
      if (currentSlots.length >= maxSlots) {
        player.gameOver = true;
        player.winner = false;
      }

      // Direct victory verification
      const remainingVisible = player.tiles.some((t) => t.visible);
      const remainingSlots = player.slots.some((s) => s !== null);
      if (!remainingVisible && !remainingSlots) {
        player.gameOver = true;
        player.winner = true;
      }

      player.lastOp = "click";
      player.lastId = id;

      // Broadcast game state
      io.to(currentRoomId).emit("game_state", room);

      // Run automatic competitors status check
      checkCoreOpponentsFinish(room, io);

      // Triggers individual game ends
      if (player.gameOver) {
        if (player.winner) {
          socket.emit("player_finished", { outcome: "win" });
        } else {
          socket.emit("player_finished", { outcome: "lose" });
        }
      }
    });

    // Props: Client Undo
    socket.on("use_undo", () => {
      if (!currentRoomId || !rooms[currentRoomId]) return;
      const room = rooms[currentRoomId];
      const player = room.players.find((p) => p.id === myPlayerId);
      if (!player || player.gameOver || player.props.undo <= 0) return;

      const lastAction = player.history.pop();
      if (!lastAction) return;

      const lastTileId = lastAction.tileId;
      let currentSlots = player.slots.filter((s) => s !== null && s.id !== lastTileId);
      const tile = player.tiles.find((t) => t.id === lastTileId);
      if (tile) tile.visible = true;

      player.slots = Array(7).fill(null);
      currentSlots.forEach((s, idx) => {
        player.slots[idx] = s;
      });

      player.props.undo--;
      player.lastOp = "undo";
      player.lastId = lastTileId;

      io.to(currentRoomId).emit("game_state", room);
    });

    // Props: Client Shuffle
    socket.on("use_shuffle", () => {
      if (!currentRoomId || !rooms[currentRoomId]) return;
      const room = rooms[currentRoomId];
      const player = room.players.find((p) => p.id === myPlayerId);
      if (!player || player.gameOver || player.props.shuffle <= 0) return;

      const visibleTiles = player.tiles.filter((t) => t.visible);
      if (visibleTiles.length === 0) return;

      const cardsDataList = visibleTiles.map((t) => ({ icon: t.icon, type: t.type }));
      cardsDataList.sort(() => Math.random() - 0.5);

      visibleTiles.forEach((tile, index) => {
        tile.icon = cardsDataList[index].icon;
        tile.type = cardsDataList[index].type;
      });

      player.props.shuffle--;
      player.lastOp = "shuffle";

      io.to(currentRoomId).emit("game_state", room);
    });

    // Props: Client Remove Out
    socket.on("use_remove", () => {
      if (!currentRoomId || !rooms[currentRoomId]) return;
      const room = rooms[currentRoomId];
      const player = room.players.find((p) => p.id === myPlayerId);
      if (!player || player.gameOver || player.props.remove <= 0) return;

      let currentSlots = player.slots.filter((s) => s !== null);
      if (currentSlots.length === 0) return;

      const removed = currentSlots.splice(-3);
      const TILE_SIZE = 72;
      const BOARD_W = 860;
      const BOARD_H = 680;
      const centerX = BOARD_W / 2;
      const bottomY = BOARD_H - TILE_SIZE * 1.8;

      removed.forEach((slotTile, i) => {
        const boardTile = player.tiles.find((t) => t.id === slotTile.id);
        if (boardTile) {
          boardTile.visible = true;
          boardTile.x = centerX + (i - (removed.length - 1) / 2) * (TILE_SIZE * 1.1);
          boardTile.y = bottomY;
          boardTile.zIndex = 15000 + i;
        }
      });

      player.slots = Array(7).fill(null);
      currentSlots.forEach((s, idx) => {
        player.slots[idx] = s;
      });

      player.props.remove--;
      player.history = [];
      player.lastOp = "remove";
      player.lastIds = removed.map((s) => s.id);

      io.to(currentRoomId).emit("game_state", room);
    });

    // Use Earned Tool Sabotage against Opponent
    socket.on("use_tool", ({ toolName, targetId }) => {
      if (!currentRoomId || !rooms[currentRoomId]) return;
      const room = rooms[currentRoomId];
      const me = room.players.find((p) => p.id === myPlayerId);
      if (!me || me.gameOver) return;

      // Verify tool exists in player inventory
      const toolIdx = me.tools.indexOf(toolName);
      if (toolIdx === -1) return;

      // Find target opponent (either specific targetId or first active player who is not me and not gameOver)
      let opponent;
      if (targetId) {
        opponent = room.players.find((p) => p.id === targetId && !p.gameOver);
      } else {
        opponent = room.players.find((p) => p.id !== myPlayerId && p.seatIndex < 10 && !p.gameOver);
      }

      if (!opponent) {
        socket.emit("error_msg", "未找到适合施放该道具的有效选手！");
        return;
      }

      // Remove tool
      me.tools.splice(toolIdx, 1);
      me.lastOp = "sabotage";

      // Apply Sabotages
      if (toolName === "chaos") {
        // Shuffle opponent cards
        const visibleTiles = opponent.tiles.filter((t) => t.visible);
        if (visibleTiles.length > 0) {
          const cardsData = visibleTiles.map((t) => ({ icon: t.icon, type: t.type }));
          cardsData.sort(() => Math.random() - 0.5);
          visibleTiles.forEach((tile, index) => {
            tile.icon = cardsData[index].icon;
            tile.type = cardsData[index].type;
          });
        }
        opponent.lastOp = "recv_sabotage";
        io.to(opponent.id).emit("recv_sabotage_notif", { type: "chaos", senderName: me.name });
      } else if (toolName === "fog") {
        opponent.fogActive = true;
        opponent.lastOp = "recv_sabotage";
        io.to(opponent.id).emit("recv_sabotage_notif", { type: "fog", senderName: me.name });

        // Set automatic fog decay
        setTimeout(() => {
          if (rooms[currentRoomId!]) {
            const currentRoom = rooms[currentRoomId!];
            const currentOpp = currentRoom.players.find((p) => p.id === opponent.id);
            if (currentOpp) {
              currentOpp.fogActive = false;
              io.to(currentRoomId!).emit("game_state", currentRoom);
            }
          }
        }, 6000);
      } else if (toolName === "lock") {
        opponent.lockActive = true;
        opponent.lastOp = "recv_sabotage";
        io.to(opponent.id).emit("recv_sabotage_notif", { type: "lock", senderName: me.name });

        // Lock decaying
        setTimeout(() => {
          if (rooms[currentRoomId!]) {
            const currentRoom = rooms[currentRoomId!];
            const currentOpp = currentRoom.players.find((p) => p.id === opponent.id);
            if (currentOpp) {
              currentOpp.lockActive = false;
              io.to(currentRoomId!).emit("game_state", currentRoom);
            }
          }
        }, 6000);
      } else if (toolName === "add_tiles") {
        // Drop 3 extra matching cards
        const BOARD_W = 860;
        const BOARD_H = 680;
        const randomIcon = allIcons[Math.floor(Math.random() * allIcons.length)];
        const startId = opponent.tiles.length + 1000;

        for (let i = 0; i < 3; i++) {
          opponent.tiles.push({
            id: startId + i,
            x: BOARD_W / 2 + (i - 1) * 80 + (Math.random() - 0.5) * 40,
            y: BOARD_H - 180 + (Math.random() - 0.5) * 20,
            zIndex: 18000 + i,
            icon: randomIcon.icon,
            type: randomIcon.type,
            visible: true,
          });
        }
        opponent.lastOp = "add_tiles_sabotage";
        io.to(opponent.id).emit("recv_sabotage_notif", { type: "add_tiles", senderName: me.name });
      }

      io.to(currentRoomId).emit("game_state", room);
    });

    // Chat handling
    socket.on("chat_message", ({ message, nickname }) => {
      if (!currentRoomId) return;
      io.to(currentRoomId).emit("chat_broadcast", {
        nickname: nickname || "游客",
        message,
      });
    });

    // Post match performance log
    socket.on("submit_score", ({ nickname, eliminated, time }) => {
      if (!nickname) return;
      const cleanNick = nickname.trim().slice(0, 8);

      const existing = leaderboard.find((l) => l.nickname === cleanNick);
      if (!existing) {
        leaderboard.push({ nickname: cleanNick, eliminated, time });
      } else {
        if (
          eliminated > existing.eliminated ||
          (eliminated === existing.eliminated && time < existing.time)
        ) {
          existing.eliminated = eliminated;
          existing.time = time;
        }
      }

      // Sort leaderboard
      leaderboard.sort((a, b) => {
        if (b.eliminated !== a.eliminated) return b.eliminated - a.eliminated;
        return a.time - b.time;
      });

      leaderboard = leaderboard.slice(0, 15); // Top 15 players
      io.emit("leaderboard_update", leaderboard);
    });

    socket.on("get_leaderboard", () => {
      socket.emit("leaderboard_update", leaderboard);
    });

    // Clean disconnects
    socket.on("disconnect", () => {
      if (currentRoomId && rooms[currentRoomId]) {
        const room = rooms[currentRoomId];
        
        // Record if the disconnecting player was actually playing
        const wasCompetitor = room.players.some((p) => p.id === myPlayerId && p.seatIndex < 10);
        
        room.players = room.players.filter((p) => p.id !== myPlayerId);

        if (room.players.length === 0) {
          delete rooms[currentRoomId];
        } else {
          if (room.ownerId === myPlayerId) {
            const sorted = [...room.players].sort((a, b) => a.seatIndex - b.seatIndex);
            room.ownerId = sorted[0].id;
          }
          io.to(currentRoomId).emit("room_state", room);
          
          if (wasCompetitor && room.gameActive) {
            checkCoreOpponentsFinish(room, io);
          }
        }
      }
    });
  });

  // Serve static assets correctly using Vite middleware in development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Production statics
    let distPath = path.join(process.cwd(), "dist");
    if (!fs.existsSync(path.join(distPath, "index.html"))) {
      distPath = __dirname;
    }
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`🚀 Server fully operational on http://localhost:${PORT}`);
  });
}

startServer();
