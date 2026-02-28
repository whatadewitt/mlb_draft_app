export interface Player {
  id: string;
  name: string;
  adp: number;
  price: number;
  iPrice: number;
  cost: number;
  position: string;
  notes: string;
  target: boolean;
  drafted: boolean;
  avoid: boolean;
  injured: boolean;
  customPrice: number;
  tiers: string[];
}

export interface ProjectionValue {
  price: number;
  iPrice: number;
  adp: number;
}

export interface ProjectionWeights {
  [system: string]: { hitters: number; pitchers: number };
}
