function seededRandom(seed: number): number {
  const x = Math.sin(seed++) * 10000;
  return x - Math.floor(x);
}

function createStaggeredGrid(
  positions: { x: number; y: number; zIndex: number }[],
  centerX: number,
  centerY: number,
  TILE_SIZE: number,
  layers: number,
  rows: number,
  cols: number,
  xOffset: number,
  yOffset: number,
  baseZ: number,
  seed: number
): number {
  let currentSeed = seed;
  for (let l = 0; l < layers; l++) {
    const currentLX = centerX - (cols * TILE_SIZE) / 2 + l * xOffset;
    const currentLY = centerY - (rows * TILE_SIZE) / 2 + l * yOffset;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        positions.push({
          x: currentLX + c * TILE_SIZE + (seededRandom(currentSeed++) - 0.5) * 5,
          y: currentLY + r * TILE_SIZE + (seededRandom(currentSeed++) - 0.5) * 5,
          zIndex: baseZ + l * 50 + r * 10 + c,
        });
      }
    }
  }
  return currentSeed;
}

export function getDailyLayout(
  TILE_SIZE: number,
  BOARD_W: number,
  BOARD_H: number
): { x: number; y: number; zIndex: number }[] {
  const date = new Date();
  let seed = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();

  const positions: { x: number; y: number; zIndex: number }[] = [];
  const centerX = BOARD_W / 2;
  const centerY = BOARD_H / 2 - 80;

  // 1. Auxiliary side stacks
  const createSideStacks = () => {
    const createS = (x: number, y: number, bZ: number) => {
      for (let l = 0; l < 5; l++) {
        for (let r = 0; r < 5; r++) {
          for (let c = 0; c < 2; c++) {
            positions.push({
              x: x + c * TILE_SIZE * 0.2,
              y: y + r * TILE_SIZE * 0.3,
              zIndex: bZ + l * 50 + r * 5 + c,
            });
          }
        }
      }
    };
    createS(60, 150, 5000);
    createS(BOARD_W - TILE_SIZE * 1.2 - 60, 150, 6000);
    const bottomY = BOARD_H - 160;
    for (let l = 0; l < 5; l++) {
      for (let c = 0; c < 5; c++) {
        positions.push({
          x: centerX - TILE_SIZE * 2.5 + c * TILE_SIZE,
          y: bottomY,
          zIndex: 7000 + l * 10 + c,
        });
      }
      for (let c = 0; c < 7; c++) {
        positions.push({
          x: centerX - TILE_SIZE * 3.5 + c * TILE_SIZE,
          y: bottomY + TILE_SIZE * 0.6,
          zIndex: 8000 + l * 10 + c,
        });
      }
    }
  };
  createSideStacks();

  // 2. Middle staggered grids
  const mode = Math.floor(seededRandom(seed++) * 3);

  if (mode === 0) {
    seed = createStaggeredGrid(positions, centerX - 100, centerY, TILE_SIZE, 10, 4, 2, 10, 10, 0, seed);
    seed = createStaggeredGrid(positions, centerX + 100, centerY, TILE_SIZE, 10, 4, 2, -10, 10, 1000, seed);
    seed = createStaggeredGrid(positions, centerX, centerY, TILE_SIZE, 8, 3, 3, 36, 36, 2000, seed);
  } else if (mode === 1) {
    seed = createStaggeredGrid(positions, centerX, centerY, TILE_SIZE, 12, 2, 6, 0, 15, 0, seed);
    seed = createStaggeredGrid(positions, centerX, centerY, TILE_SIZE, 12, 6, 2, 15, 0, 1000, seed);
  } else {
    const offsets = [
      { x: -80, y: -80 },
      { x: 80, y: -80 },
      { x: -80, y: 80 },
      { x: 80, y: 80 },
    ];
    offsets.forEach((off, i) => {
      seed = createStaggeredGrid(
        positions,
        centerX + off.x,
        centerY + off.y,
        TILE_SIZE,
        8,
        3,
        3,
        -off.x / 10,
        -off.y / 10,
        i * 1000,
        seed
      );
    });
  }

  return positions;
}
