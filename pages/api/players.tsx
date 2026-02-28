import readline from "readline";
import fs from "fs";
import path from "path";
import { Player, ProjectionValue } from "../../utils/types";
import { playerLimits } from "../../utils/constants";
import { getPlayerNotes, sortByPrice } from "../../utils/shared";

function parseCsvLine(line: string): string[] {
  const values: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      values.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  values.push(current.trim());
  return values;
}

function discoverProjectionSystems(): string[] {
  const dataDir = path.join(process.cwd(), "data");
  const files = fs.readdirSync(dataDir);
  const systems = new Set<string>();

  const hitterSystems = new Set<string>();
  const pitcherSystems = new Set<string>();

  for (const file of files) {
    const hitterMatch = file.match(/^hitters-(.+)\.csv$/);
    const pitcherMatch = file.match(/^pitchers-(.+)\.csv$/);
    if (hitterMatch) hitterSystems.add(hitterMatch[1]);
    if (pitcherMatch) pitcherSystems.add(pitcherMatch[1]);
  }

  // Only include systems that have both a hitters and pitchers file
  Array.from(hitterSystems).forEach((s) => {
    if (pitcherSystems.has(s)) systems.add(s);
  });

  return Array.from(systems).sort();
}

async function getPlayersFromCsv(filename: string): Promise<Player[]> {
  const players: Player[] = [];
  const filePath = path.join(process.cwd(), "data", `${filename}.csv`);

  if (!fs.existsSync(filePath)) return players;

  const playerData = readline.createInterface({
    input: fs.createReadStream(filePath),
    output: process.stdout,
    terminal: false,
  });

  let headers: string[] = [];
  let isFirstLine = true;

  for await (const line of playerData) {
    const values = parseCsvLine(line);

    if (isFirstLine) {
      headers = values;
      isFirstLine = false;
      continue;
    }

    const col = (name: string) => {
      const idx = headers.indexOf(name);
      return idx >= 0 ? values[idx] : "";
    };

    const cost = col("Cost");
    const playerId = col("PlayerId");
    const nameASCII = col("NameASCII");

    if (!playerId) continue;

    let player = {
      id: playerId,
      price: parseFloat(col("Dollars")) || 0,
      iPrice: cost ? parseFloat(cost) : parseFloat(col("Adjusted")) || 0,
      cost: cost ? parseFloat(cost) : 0,
      drafted: !!cost,
      name: nameASCII,
      adp: parseFloat(col("ADP")) || 999,
      position: col("POS"),
      notes: "",
      target: false,
    } as Player;

    player = getPlayerNotes(player);
    players.push(player);
  }

  return players;
}

const getCustomPlayers = async (filename: string) => {
  const players: Player[] = [];
  const filePath = path.join(process.cwd(), "data", `${filename}.csv`);

  if (!fs.existsSync(filePath)) return players;

  const playerData = readline.createInterface({
    input: fs.createReadStream(filePath),
    output: process.stdout,
    terminal: false,
  });

  let idx = 0;
  for await (const line of playerData) {
    if (idx > 0) {
      const [name, team, position, price, iPrice] = line
        .replace(/"/g, "")
        .split(",");

      let player = {
        id: `custom-${idx}`,
        price: parseFloat(price),
        iPrice: parseFloat(iPrice),
        adp: -1,
        cost: 0,
        drafted: false,
        name,
        position,
        notes: "",
        target: false,
      } as Player;

      player = getPlayerNotes(player);
      players.push(player);
    }

    idx++;
  }

  return players;
};

async function loadProjectionValues(
  system: string
): Promise<{ [playerId: string]: ProjectionValue }> {
  const result: { [playerId: string]: ProjectionValue } = {};

  const hitters = await getPlayersFromCsv(`hitters-${system}`);
  const pitchers = await getPlayersFromCsv(`pitchers-${system}`);

  for (const player of [...hitters, ...pitchers]) {
    result[player.id] = {
      price: player.price,
      iPrice: player.iPrice,
      adp: player.adp,
    };
  }

  return result;
}

export async function importPlayerData(): Promise<any> {
  const systems = discoverProjectionSystems();

  if (systems.length === 0) {
    return {
      systems: [],
      playersBySystem: {},
      playerData: {
        "1B": [], "2B": [], "3B": [], SS: [], OF: [],
        SP: [], RP: [], C: [], DH: [],
      },
    };
  }

  // Load projection values for each system
  const playersBySystem: {
    [system: string]: { [playerId: string]: ProjectionValue };
  } = {};
  for (const system of systems) {
    playersBySystem[system] = await loadProjectionValues(system);
  }

  // Build canonical player list by merging across all systems
  const allHitters: Player[] = [];
  const allPitchers: Player[] = [];
  const seenIds = new Set<string>();

  for (const system of systems) {
    const hitters = await getPlayersFromCsv(`hitters-${system}`);
    const pitchers = await getPlayersFromCsv(`pitchers-${system}`);

    for (const player of hitters) {
      if (!seenIds.has(player.id)) {
        seenIds.add(player.id);
        allHitters.push(player);
      }
    }

    for (const player of pitchers) {
      if (!seenIds.has(player.id)) {
        seenIds.add(player.id);
        allPitchers.push(player);
      }
    }
  }

  const players = allHitters.concat(allPitchers);
  const playerData = {
    "1B": [],
    "2B": [],
    "3B": [],
    SS: [],
    OF: [],
    SP: [],
    RP: [],
    C: [],
    DH: [],
  };

  Object.entries(playerLimits).forEach(([key, val]) => {
    playerData[key] = players
      .filter(({ position }) => {
        if ("DH" === key) {
          return position === "DH" || position === "P/DH";
        } else {
          return position.indexOf(key) > -1;
        }
      })
      .slice(0, val);
  });

  const custom = await getCustomPlayers("custom");

  if (custom.length) {
    for (const p of custom) {
      p.position.split("/").forEach((pos) => {
        if (playerData[pos]) {
          playerData[pos].push(p);
        }
      });
    }

    Object.keys(playerLimits).forEach((key) => {
      playerData[key] = playerData[key].sort(sortByPrice);
    });
  }

  return { systems, playersBySystem, playerData };
}

export default function handler(req, res) {
  res.status(200).json({ name: "John Doe" });
}
