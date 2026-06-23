export interface Tile {
  id: number;
  x: number;
  y: number;
  zIndex: number;
  icon: string;
  type: number;
  visible: boolean;
}

export interface Player {
  id: string;
  name: string;
  seatIndex: number;
  isReady: boolean;
  eliminatedCount: number;
  tiles: Tile[];
  slots: (Tile | null)[];
  history: { tileId: number }[];
  props: {
    undo: number;
    shuffle: number;
    remove: number;
  };
  tools: string[]; // list of earned tools: 'fog' | 'add_tiles' | 'lock' | 'chaos'
  gameOver: boolean;
  winner: boolean;
  isSpectator?: boolean;
  fogActive: boolean; // is active fog applied onto this player?
  lockActive: boolean; // is active slot lock applied onto this player?
  lastOp: 'click' | 'undo' | 'shuffle' | 'remove' | 'chaos' | 'sabotage' | 'recv_sabotage' | 'add_tiles_sabotage' | null;
  lastId?: number;
  lastIds?: number[];
}

export interface Room {
  id: string;
  players: Player[];
  ownerId: string;
  gameActive: boolean;
  initialTiles: Tile[];
}

export interface LeaderboardEntry {
  nickname: string;
  eliminated: number;
  time: number;
}
