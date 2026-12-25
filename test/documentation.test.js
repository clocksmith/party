import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect } from 'chai';

/** Exported declarations with no JSDoc block directly above them. */
function undocumented(source) {
    return [...source.matchAll(/(\*\/\s*\n)?^export (?:default )?(?:async )?(?:function\*?|class|const) (\w+)/gm)]
        .filter(([, comment]) => !comment)
        .map(([, , name]) => name);
}

describe('Documentation (STYLE_GUIDE.md)', () => {
    it('finds an export without JSDoc', () => {
        expect(undocumented('/** Adds. */\nexport function add() {}\n// Subtracts.\nexport const sub = 1;\n')).to.deep.equal(['sub']);
    });

    it('every export of the laser, pattern and command-line modules has JSDoc', () => {
        const root = new URL('../', import.meta.url);
        const files = execFileSync('git', ['ls-files', '--', 'laser/*.js', 'patterns/*.js', 'cli/*.js'], { cwd: root, encoding: 'utf8' }).trim().split('\n');
        expect(files.length).to.be.above(10);
        const missing = files.flatMap((file) => undocumented(readFileSync(new URL(file, root), 'utf8')).map((name) => `${file}: ${name}`));
        expect(missing).to.deep.equal([]);
    });
});
