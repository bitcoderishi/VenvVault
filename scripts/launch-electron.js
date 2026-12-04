const { spawn } = require('child_process');
const electronPath = require('electron');

const isDev = process.argv.includes('--dev');
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

if (isDev) {
  env.VENVVAULT_DEV = '1';
} else {
  env.NODE_ENV = 'production';
  delete env.VENVVAULT_DEV;
}

const child = spawn(electronPath, ['.'], {
  stdio: 'inherit',
  env,
  windowsHide: false,
});

child.on('exit', (code) => {
  process.exit(code ?? 0);
});
