export type Extra = "wide" | "noBall" | "bye" | "legBye";
export type Dismissal =
  | "Bowled"
  | "Caught"
  | "LBW"
  | "Run Out"
  | "Stumped"
  | "Hit Wicket"
  | "Retired Hurt";
export type Player = {
  id: string;
  name: string;
  jersey?: string;
  substitute?: boolean;
};
export type Team = {
  id: string;
  name: string;
  shortName: string;
  players: Player[];
  captainId?: string;
  keeperId?: string;
};
export type OpeningBatters = { strikerId: string; nonStrikerId: string };
export type BallInput = {
  runs: number;
  extra?: Extra;
  noBallExtra?: "bye" | "legBye";
  dismissal?: Dismissal;
  dismissedId?: string;
  fielderId?: string;
  incomingId?: string;
  completedRuns?: number;
};
export type Delivery = BallInput & {
  id: string;
  strikerId: string;
  nonStrikerId: string;
  bowlerId: string;
  timestamp: string;
};
export type Innings = {
  battingTeamId: string;
  bowlingTeamId: string;
  openingStrikerId: string;
  openingNonStrikerId: string;
  currentBowlerId: string;
  currentKeeperId?: string;
  deliveries: Delivery[];
  strikeSwaps?: number[];
  declared: boolean;
  closed: boolean;
};
export type Match = {
  id: string;
  name: string;
  date: string;
  venue: string;
  overs: number;
  teams: [Team, Team];
  tossWinnerId: string;
  tossDecision: "bat" | "bowl";
  innings: Innings[];
  status: "live" | "break" | "complete";
  noResult?: boolean;
  createdAt: string;
  updatedAt: string;
  isDemo?: boolean;
};
export type BatterStats = {
  playerId: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  dismissal?: Dismissal;
  bowlerId?: string;
  fielderId?: string;
  appeared: boolean;
};
export type BowlerStats = {
  playerId: string;
  balls: number;
  maidens: number;
  runs: number;
  wickets: number;
  dots: number;
};
export type InningsStats = {
  runs: number;
  wickets: number;
  balls: number;
  extras: Record<Extra, number>;
  batters: BatterStats[];
  bowlers: BowlerStats[];
  strikerId: string;
  nonStrikerId: string;
  partnership: { runs: number; balls: number };
  fallOfWickets: {
    score: number;
    wicket: number;
    balls: number;
    playerId: string;
  }[];
  overRuns: number[];
};
