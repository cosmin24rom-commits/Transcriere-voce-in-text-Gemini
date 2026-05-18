const fs  = require('fs');
const cp  = require('child_process');
const path = require('path');

const root    = path.join(__dirname, '..');
const exePath = path.join(root, 'Transcriere.exe');
const icoPath = path.join(__dirname, 'icon.ico');
const rcedit  = path.join(
  process.env.LOCALAPPDATA,
  'electron-builder', 'Cache', 'winCodeSign', '023181351', 'rcedit-x64.exe'
);

// Citesc exe-ul original
const original = fs.readFileSync(exePath);

// Calculez sfarsitul sectiunii PE (inainte de overlay NSIS)
const peOff    = original.readUInt32LE(0x3C);
const nSec     = original.readUInt16LE(peOff + 6);
const optSz    = original.readUInt16LE(peOff + 20);
const firstSec = peOff + 24 + optSz;
let peEnd = 0;
for (let i = 0; i < nSec; i++) {
  const so = firstSec + i * 40;
  const ro = original.readUInt32LE(so + 20);
  const rs = original.readUInt32LE(so + 16);
  peEnd = Math.max(peEnd, ro + rs);
}
console.log(`PE: ${Math.round(peEnd/1024)} KB | Overlay: ${Math.round((original.length-peEnd)/1024/1024*10)/10} MB`);

// Salvez overlay-ul NSIS
const overlay = Buffer.from(original.slice(peEnd));

// rcedit modifica PE (si taie overlay-ul)
cp.execFileSync(rcedit, [exePath, '--set-icon', icoPath]);
const modPE = fs.readFileSync(exePath);
console.log(`PE modificat: ${Math.round(modPE.length/1024)} KB`);

// Reconstruiesc: PE modificat + overlay original
const full = Buffer.concat([modPE, overlay]);
fs.writeFileSync(exePath, full);
console.log(`Exe reconstruit: ${Math.round(full.length/1024/1024*10)/10} MB`);
