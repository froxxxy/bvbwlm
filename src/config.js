const DEFAULT_SEASON = process.env.BVBW_SEASON ?? "2025/2026";

const DISCIPLINES = {
  "8-ball": {
    key: "8-ball",
    label: "8-Ball",
    disciplineId: "2",
    tournamentNamePattern: /landesmeisterschaft\s+8er\s+ball/i,
    titlePrefixPattern: /^landesmeisterschaft\s+8er\s+ball\s*/i,
  },
  "9-ball": {
    key: "9-ball",
    label: "9-Ball",
    disciplineId: "3",
    tournamentNamePattern: /landesmeisterschaft\s+9er\s+ball/i,
    titlePrefixPattern: /^landesmeisterschaft\s+9er\s+ball\s*/i,
  },
};

const ACTIVE_DISCIPLINE = process.env.ACTIVE_DISCIPLINE ?? "8-ball";

module.exports = {
  ACTIVE_DISCIPLINE,
  DEFAULT_SEASON,
  DISCIPLINES,
};
