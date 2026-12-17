// Build step: the syllabus PDF is stored as base64 text (scripts/syllabus-pdf.b64)
// because the GitHub snapshot push only accepts UTF-8 text files, not binaries.
// This decodes it to public/MCA-Syllabus.pdf at build time (Vercel + local build).
// public/MCA-Syllabus.pdf is gitignored so the binary never enters the snapshot.
const fs = require('fs');
const path = require('path');

const src = path.join(__dirname, 'syllabus-pdf.b64');
const dest = path.join(__dirname, '..', 'public', 'MCA-Syllabus.pdf');
const EXPECTED_BYTES = 2204658;

const b64 = fs.readFileSync(src, 'utf8').replace(/\s+/g, '');
const buf = Buffer.from(b64, 'base64');
if (buf.length !== EXPECTED_BYTES || buf.slice(0, 4).toString('latin1') !== '%PDF') {
  console.error(`decode-syllabus: bad PDF (bytes=${buf.length}, header=${buf.slice(0, 4).toString('latin1')})`);
  process.exit(1);
}
fs.writeFileSync(dest, buf);
console.log(`decode-syllabus: wrote public/MCA-Syllabus.pdf (${buf.length} bytes)`);
