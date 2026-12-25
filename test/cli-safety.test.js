import { expect } from 'chai';
import { DMXCLIApplication } from '../cli/dmx-cli.js';
import { DMXController, DMXSerialInterface } from '../laser/dmx.js';
import { MockSerialPort } from '../laser/dmx-mock.js';
import { ProfileBasedDeviceControl } from '../laser/dmx-profile-based-control.js';

const profile = { name: 'Mock', channelCount: 4, channels: { brightness: { channel: 1, min: 0, max: 255 } } };

// Quitting must send an all-zero frame before the process exits, and output must reach only the
// fixture the person named. Mock port only.
describe('DMX CLI safety', () => {
    let app, controller, serial, writes, exits, log, error;

    beforeEach(async () => {
        ({ log, error } = console);
        console.log = console.error = () => {};
        serial = new DMXSerialInterface({ portPath: '/dev/tty.mock' });
        serial.on('error', () => {});
        serial.port = new MockSerialPort({ simulateDevice: false });
        writes = [];
        const write = serial.port.write.bind(serial.port);
        serial.port.write = (data, callback) => {
            writes.push(Buffer.from(data));
            return write(data, callback);
        };
        controller = new DMXController({ serialInterface: serial });
        controller.on('error', () => {});
        app = new DMXCLIApplication();
        app.dmxController = controller;
        app.laserDevice = new ProfileBasedDeviceControl({ dmxController: controller, profile, startAddress: 1 });
        await app.laserDevice.connect();
        app.isConnected = true;
        exits = [];
    });

    afterEach(() => {
        controller.stopRefreshLoop();
        Object.assign(console, { log, error });
    });

    // A frame is the start code plus the channels; the one-byte writes are DMX breaks.
    const frames = () => writes.filter((data) => data.length > 1);
    const exit = (code) => exits.push({ code, frames: frames().length });

    it('sends an all-zero frame last, then exits 0', async () => {
        controller.updateChannel(1, 255);
        await serial.sendRawDmxFrame(Buffer.from([255, 0, 0, 0]));
        expect(frames().at(-1).some((byte) => byte !== 0)).to.equal(true);
        await app.quit(0, exit);
        expect(frames().at(-1).every((byte) => byte === 0)).to.equal(true);
        expect(exits).to.deep.equal([{ code: 0, frames: frames().length }]);
    });

    it('waits for a frame that is still going out instead of skipping the blackout', async () => {
        const lit = serial.sendRawDmxFrame(Buffer.from([255, 255, 255, 255]));
        await app.quit(0, exit);
        await lit;
        expect(frames().at(-1).every((byte) => byte === 0)).to.equal(true);
        expect(exits[0].code).to.equal(0);
    });

    it('exits 1 when the blackout frame cannot be written', async () => {
        serial.port.write = (data, callback) => callback(new Error('cable pulled'));
        await app.quit(0, exit);
        expect(exits.map(({ code }) => code)).to.deep.equal([1]);
    });

    it('exits 1 when the port hangs', async () => {
        app.shutdownTimeoutMs = 50;
        serial.port.write = () => {};
        await app.quit(0, exit);
        expect(exits.map(({ code }) => code)).to.deep.equal([1]);
    });

    it('shuts down once however often it is asked, from q and Ctrl-C alike', async () => {
        const keys = {};
        app.bindQuitKeys({ key: (names, handler) => names.forEach((name) => (keys[name] = handler)) });
        app.quit = ((quit) => (code) => quit.call(app, code, exit))(app.quit);
        await Promise.all([keys.q(), keys['C-c'](), keys.q()]);
        expect(exits).to.have.length(1);
        expect(frames().at(-1).every((byte) => byte === 0)).to.equal(true);
    });

    it('writes presets at the fixture start address', async () => {
        app.laserDevice.startAddress = 10;
        app.currentProfile = { ...profile, presets: { full: { channels: { brightness: 200 } } } };
        await app.applyPreset('full');
        expect([controller.dmxState[1], controller.dmxState[10]]).to.deep.equal([0, 200]);
    });

    it('never swaps the named port or profile for the saved config', async () => {
        const loads = [];
        app.loadSavedConfig = async () => loads.push('saved');
        app.profileManager.loadAllProfiles = async () => {};
        app.profileManager.getProfile = () => undefined;
        for (const named of [{ profile: 'x' }, { port: '/dev/tty.x' }, { profile: 'x', port: '/dev/tty.x' }]) {
            expect(await app.setupWizard({ nonInteractive: true, ...named })).to.equal(false);
        }
        expect(loads).to.deep.equal([]);
        await app.setupWizard({ nonInteractive: true });
        expect(loads).to.deep.equal(['saved']);
    });

    it('refuses to guess between two serial ports', async () => {
        const listPorts = DMXSerialInterface.listPorts;
        DMXSerialInterface.listPorts = async () => [{ path: '/dev/tty.a' }, { path: '/dev/tty.b' }];
        try {
            app.profileManager.loadAllProfiles = async () => {};
            app.profileManager.getProfile = () => profile;
            expect(await app.setupWizard({ nonInteractive: true, profile: 'mock' })).to.equal(false);
        } finally {
            DMXSerialInterface.listPorts = listPorts;
        }
    });
});
