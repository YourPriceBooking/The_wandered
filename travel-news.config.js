// Keep the stable symlink in PM2 so restarts pick up the current release.
module.exports = {
  apps: [{
    name: 'the-wandered-travel-news',
    cwd: process.env.CURRENT_LINK || process.cwd(),
    script: 'scripts/refresh-travel-news.cjs',
    args: '--watch',
    exec_mode: 'fork',
    instances: 1,
    restart_delay: 60000,
    watch: false,
  }],
};
