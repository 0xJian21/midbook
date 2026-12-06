// The console bundle, shared so the landing can fetch it while idle and /app opens without a wait.
export const loadConsole = () => import("./ConsoleRoutes")
