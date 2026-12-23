// Dark mode removed — app uses light theme only (AptiNexus brand palette)
export function useTheme() {
  // Always light. Keep signature compatible in case it's imported anywhere.
  const theme = 'light';
  const toggleTheme = () => {};
  return [theme, toggleTheme];
}
