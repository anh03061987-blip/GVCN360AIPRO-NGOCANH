const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function cleanAndWrite(srcPath, destPath, expectedHash) {
  console.log(`Processing ${srcPath} -> ${destPath}...`);
  const raw = fs.readFileSync(srcPath, 'utf8');
  const lines = raw.split(/\r?\n/);
  const cleanedLines = lines.map(line => {
    // Check if line matches pattern <digits>: <content>
    const match = line.match(/^\d+:\s?(.*)$/);
    if (match) {
      return match[1];
    }
    return line;
  });
  const content = cleanedLines.join('\n');
  fs.writeFileSync(destPath, content, 'utf8');
  const actualHash = crypto.createHash('sha256').update(content).digest('hex');
  console.log(`Hash for ${destPath}: ${actualHash} (Expected: ${expectedHash})`);
  if (expectedHash && actualHash !== expectedHash) {
    console.error(`WARNING: Hash mismatch for ${destPath}!`);
  }
}

try {
  cleanAndWrite(
    '/app/applet/public/assets/aistudio/App_1c5b520d.tsx',
    '/app/applet/src/App.tsx',
    '1c5b520d7cc752e132ac14286725cb5c14733850ba34c04f1f632ee35d7ad402'
  );
  cleanAndWrite(
    '/app/applet/public/assets/aistudio/FlexibleEmulationTabs_8f22dd6a.tsx',
    '/app/applet/src/components/tabs/FlexibleEmulationTabs.tsx',
    '8f22dd6a4bf947d0c2c8405c35f67a628dfaea89e88b3cda3ba8fd053233ee2b'
  );
  console.log('Patch application completed successfully.');
} catch (err) {
  console.error('Error applying patch:', err);
  process.exit(1);
}
