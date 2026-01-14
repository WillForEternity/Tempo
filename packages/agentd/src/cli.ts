#!/usr/bin/env node
// Tempo agentd CLI - starts the daemon

import { Daemon } from './daemon.js';

const PORT = parseInt(process.env.TEMPO_PORT || '7749', 10);
const DATA_DIR = process.env.TEMPO_DATA_DIR || `${process.env.HOME}/.tempo`;

async function main() {
  console.log(`
╔════════════════════════════════════════════════════════════╗
║                                                            ║
║   ████████╗███████╗███╗   ███╗██████╗  ██████╗             ║
║   ╚══██╔══╝██╔════╝████╗ ████║██╔══██╗██╔═══██╗            ║
║      ██║   █████╗  ██╔████╔██║██████╔╝██║   ██║            ║
║      ██║   ██╔══╝  ██║╚██╔╝██║██╔═══╝ ██║   ██║            ║
║      ██║   ███████╗██║ ╚═╝ ██║██║     ╚██████╔╝            ║
║      ╚═╝   ╚══════╝╚═╝     ╚═╝╚═╝      ╚═════╝             ║
║                                                            ║
║   Agent Daemon v0.1.0                                      ║
║   Quiet • Observational • Frictionless                     ║
║                                                            ║
╚════════════════════════════════════════════════════════════╝
`);

  const daemon = new Daemon({
    port: PORT,
    dataDir: DATA_DIR,
  });

  // Graceful shutdown
  process.on('SIGINT', async () => {
    console.log('\n[agentd] Shutting down gracefully...');
    await daemon.stop();
    process.exit(0);
  });

  process.on('SIGTERM', async () => {
    console.log('\n[agentd] Received SIGTERM, shutting down...');
    await daemon.stop();
    process.exit(0);
  });

  try {
    await daemon.start();
    console.log(`[agentd] Listening on http://localhost:${PORT}`);
    console.log(`[agentd] Data directory: ${DATA_DIR}`);
    console.log(`[agentd] Ready to orchestrate.`);
  } catch (error) {
    console.error('[agentd] Failed to start:', error);
    process.exit(1);
  }
}

main();
