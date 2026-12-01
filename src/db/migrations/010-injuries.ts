/** Injury areas the user asked GymPal to warn about. */
export const up = `
ALTER TABLE profile ADD COLUMN injuries_json TEXT NOT NULL DEFAULT '[]';
`;
