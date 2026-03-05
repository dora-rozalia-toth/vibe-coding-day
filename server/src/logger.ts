const DEBUG = process.env.DEBUG !== "false"; // on by default in dev; set DEBUG=false to silence

function timestamp(): string {
  return new Date().toISOString();
}

function tag(level: string, ns: string): string {
  return `[${timestamp()}] [${level.padEnd(5)}] [${ns}]`;
}

export function createLogger(namespace: string) {
  return {
    info: (...args: unknown[]) => {
      console.log(tag("INFO", namespace), ...args);
    },
    debug: (...args: unknown[]) => {
      if (DEBUG) console.log(tag("DEBUG", namespace), ...args);
    },
    warn: (...args: unknown[]) => {
      console.warn(tag("WARN ", namespace), ...args);
    },
    error: (...args: unknown[]) => {
      console.error(tag("ERROR", namespace), ...args);
    },
  };
}
