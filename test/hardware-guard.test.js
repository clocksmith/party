import { expect } from 'chai';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// This suite must not reach a serial port unless a person asks for hardware.
describe('Hardware suites', () => {
    it('refuse to drive a real laser without --hardware', () => {
        const suite = fileURLToPath(new URL('devices/generic-laser.test.js', import.meta.url));
        for (const args of [[], ['--full'], ['--port=/dev/no-such-port']]) {
            const run = spawnSync(process.execPath, [suite, ...args], { encoding: 'utf8', timeout: 20000 });
            expect(run.status, run.stdout).to.equal(2);
            expect(run.stderr).to.match(/Pass --hardware/);
            expect(run.stdout).to.not.match(/Port:/);
        }
    });
});
