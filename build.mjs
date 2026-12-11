import fs from 'node:fs';
import ts from 'typescript';

const target = new URL('./dist/', import.meta.url);
fs.mkdirSync(target, { recursive: true });
const sources = [
  ['index.html', './index.html'],
  ['privacy.html', './privacy.html'],
  ['terms.html', './terms.html'],
  ['react-style.css', './react-style.css'],
  ['style.css', './style.css'],
  ['react.js', './node_modules/react/umd/react.production.min.js'],
  ['react-dom.js', './node_modules/react-dom/umd/react-dom.production.min.js']
];
for (const [file, source] of sources) fs.copyFileSync(new URL(source, import.meta.url), new URL(file, target));
const source = fs.readFileSync(new URL('./app.jsx', import.meta.url), 'utf8');
const result = ts.transpileModule(source, {
  fileName: 'app.jsx', reportDiagnostics: true,
  compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None }
});
if (result.diagnostics.some(diagnostic => diagnostic.category === ts.DiagnosticCategory.Error)) {
  throw new Error(ts.formatDiagnosticsWithColorAndContext(result.diagnostics, {
    getCurrentDirectory: () => process.cwd(), getCanonicalFileName: file => file, getNewLine: () => '\n'
  }));
}
fs.writeFileSync(new URL('app.js', target), result.outputText);


