import { readdirSync, readFileSync } from 'node:fs';
import { expect } from 'chai';
import { ProfileValidator } from '../laser/dmx-profile-validator.js';

const folder = new URL('../device-profiles/', import.meta.url);
const errorsOf = (profile) => new ProfileValidator().validate(profile).errors;

// Reads JSON only. Nothing here opens a port.
describe('Device profiles', () => {
    const files = readdirSync(folder).filter((file) => file.endsWith('.json'));

    it('has profiles to check', () => expect(files).to.not.be.empty);

    for (const file of files) {
        it(`${file} is valid`, () => {
            expect(errorsOf(JSON.parse(readFileSync(new URL(file, folder), 'utf8')))).to.deep.equal([]);
        });
    }

    it('checks { value, mode } the same way in presets and macros', () => {
        const color = { channel: 1, type: 'enum', values: { off: 0, red: { min: 1, max: 31 } } };
        const using = (value) => errorsOf({
            name: 'Mock', channelCount: 1, channels: { color },
            presets: { p: { channels: { color: value } } },
            macros: { m: { steps: [{ channels: { color: value }, duration: 1 }] } },
        });
        expect(using(16)).to.deep.equal([]);
        expect(using({ value: 16, mode: 'red' })).to.deep.equal([]);
        expect(using({ value: 16, mode: 'purple' })).to.have.length(2);
        expect(using({ value: 999, mode: 'red' })).to.have.length(2);
        expect(using({ value: 'red' })).to.have.length(2);
    });
});
