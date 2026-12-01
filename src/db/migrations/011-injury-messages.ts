/** Whether exercise injury messages are shown. On by default. */
export const up = `
ALTER TABLE profile ADD COLUMN injury_warnings INTEGER NOT NULL DEFAULT 1;
`;
