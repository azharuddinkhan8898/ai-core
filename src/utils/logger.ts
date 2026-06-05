import chalk from "chalk";

/**
 * Thin wrapper around chalk + console. Keeping logging centralized lets us
 * swap output sinks later (JSON output, structured logs) without touching
 * every command.
 */
export const log = {
  info(msg: string): void {
    console.log(msg);
  },
  success(msg: string): void {
    console.log(`${chalk.green("✓")} ${msg}`);
  },
  warn(msg: string): void {
    console.warn(`${chalk.yellow("!")} ${msg}`);
  },
  error(msg: string): void {
    console.error(`${chalk.red("✗")} ${msg}`);
  },
  dim(msg: string): void {
    console.log(chalk.dim(msg));
  },
  heading(msg: string): void {
    console.log(chalk.bold.cyan(msg));
  },
};
