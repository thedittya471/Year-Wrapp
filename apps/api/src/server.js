import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { connectStores } from "./stores.js";

let config;
try {
  config = loadConfig();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

const log = (e) => console.log(JSON.stringify(e));
const stores = connectStores(config);
const server = createApp({ config, log, mongo: stores.mongo }).listen(config.port, (error) => {
  if (error) {
    console.error(`API could not listen on port ${config.port}: ${error.code ?? error.message}`);
    process.exitCode = 1;
    return;
  }
  console.log(`API listening on port ${server.address().port}`);
});
// Outlive the load balancer's idle timeout so it never reuses a socket Node just closed (random 502s under load).
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close(() => stores.close().finally(() => process.exit(0)));
    server.closeIdleConnections();
    setTimeout(() => server.closeAllConnections(), 10_000).unref(); // open party event streams never go idle
  });
}
