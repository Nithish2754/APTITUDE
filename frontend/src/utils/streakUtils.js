/**
 * Helper to get the current date in Asia/Kolkata (IST) timezone formatted as YYYY-MM-DD.
 */
export const getTodayDateIST = () => {
  const options = { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' };
  const formatter = new Intl.DateTimeFormat('en-CA', options); // en-CA defaults to YYYY-MM-DD
  return formatter.format(new Date());
};

/**
 * Checks if two date strings in YYYY-MM-DD format are consecutive calendar days.
 * Returns true if todayStr is exactly 1 day after lastLoginStr.
 */
export const isConsecutiveDay = (lastLoginStr, todayStr) => {
  if (!lastLoginStr || !todayStr) return false;

  const [lastY, lastM, lastD] = lastLoginStr.split('-').map(Number);
  const [todayY, todayM, todayD] = todayStr.split('-').map(Number);

  // Use UTC to avoid local DST issues
  const lastDate = new Date(Date.UTC(lastY, lastM - 1, lastD));
  const todayDate = new Date(Date.UTC(todayY, todayM - 1, todayD));

  const diffTime = todayDate - lastDate;
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

  return diffDays === 1;
};
