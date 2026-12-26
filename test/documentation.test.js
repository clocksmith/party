import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { expect } from 'chai';

/** Exported declarations with no JSDoc block directly above them. */
function undocumented(source) {
    return [...source.matchAll(/(\*\/\s*\n)?^export (?:default )?(?:async )?(?:function\*?|class|const) (\w+)/gm)]
        .filter(([, comment]) => !comment)
        .map(([, , name]) => name);
}

/** Commands in a guide that name an npm script or a test file that does not exist. */
function missingCommands(markdown, scripts, exists) {
    const npm = [...markdown.matchAll(/(?<![-\w/])npm (?:run ([\w:-]+)|(start|test))\b/g)].map(([, script, short]) => script ?? short);
    const files = [...markdown.matchAll(/^(?:node|npx mocha) (?:--[\w-]+ )*(test\/[\w./-]+\.js)\b/gm)].map(([, file]) => file);
    return [...new Set([...npm.filter((name) => !Object.hasOwn(scripts, name)), ...files.filter((file) => !exists(file))])];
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

    it('finds a command that does not exist', () => {
        const sample = 'npm run gone:now\nnpm test\nnode --inspect-brk test/gone.js\nnpx mocha test/kept.js\n';
        expect(missingCommands(sample, { test: '' }, (file) => file === 'test/kept.js')).to.deep.equal(['gone:now', 'test/gone.js']);
    });

    it('every command in a guide exists', () => {
        const root = new URL('../', import.meta.url);
        const { scripts } = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
        // The take-home exercise is a separate package.
        const files = execFileSync('git', ['ls-files', '--', '*.md', ':!standard_takehome'], { cwd: root, encoding: 'utf8' }).trim().split('\n');
        expect(files.length).to.be.above(10);
        const missing = files.flatMap((file) => missingCommands(readFileSync(new URL(file, root), 'utf8'), scripts, (name) => existsSync(new URL(name, root))).map((name) => `${file}: ${name}`));
        expect(missing).to.deep.equal([]);
    });
});
