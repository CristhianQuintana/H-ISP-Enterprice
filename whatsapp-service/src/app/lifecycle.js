export function bindLifecycle({ server, sessions, logger, host, port }) {
  const shutdown = async (signal) => {
    logger.info('Deteniendo el servicio WhatsApp.', { signal });
    await sessions.stop();
    await new Promise((resolve) => server.close(resolve));
    process.exit(0);
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });

  return new Promise((resolve) => {
    server.listen(port, host, () => {
      logger.info('Servicio WhatsApp en escucha.', { host, port });
      resolve();
    });
  });
}
