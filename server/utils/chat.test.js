const expect = require('expect');
const connect = require('socket.io-client');
const {server, io} = require('../server');

const receive = (socket, event) => new Promise(resolve => socket.once(event, resolve));
const send = (socket, event, data) => new Promise(resolve => socket.emit(event, data, resolve));

describe('lobby', () => {
  let origin;
  let clients;

  before(done => {
    server.listen(0, '127.0.0.1', () => {
      origin = `http://127.0.0.1:${server.address().port}`;
      done();
    });
  });
  beforeEach(() => { clients = []; });
  afterEach(() => clients.forEach(socket => socket.close()));
  after(done => io.close(done));

  function join() {
    const client = connect(origin, {forceNew: true, reconnection: false});
    clients.push(client);
    return client;
  }

  it('updates both guests on join and removes the disconnected guest', async () => {
    const first = join();
    const [name, initial] = await Promise.all([receive(first, 'identity'), receive(first, 'presence')]);
    expect(initial).toEqual([name]);
    const second = join();
    const [other, left, right] = await Promise.all([
      receive(second, 'identity'), receive(first, 'presence'), receive(second, 'presence')
    ]);
    expect(other).not.toBe(name);
    expect(left).toEqual([name, other]);
    expect(right).toEqual(left);
    const update = receive(first, 'presence');
    second.close();
    expect(await update).toEqual([name]);
  });

  it('rejects empty or oversized messages and assigns identity on the server', async () => {
    const sender = join();
    const name = await receive(sender, 'identity');
    const reader = join();
    await receive(reader, 'identity');
    const next = receive(reader, 'newMessage');
    for (const data of [null, {}, {text: 1}, {text: '  '}, {text: 'a'.repeat(2001)}]) {
      expect(await send(sender, 'createMessage', data)).toBe(false);
    }
    expect(await send(sender, 'createMessage', {from: 'Admin', text: ' Hello '})).toBe(true);
    expect(await next).toMatchObject({from: name, text: 'Hello'});
    const another = receive(reader, 'newMessage');
    sender.emit('createMessage', {text: 'No callback'});
    expect(await another).toMatchObject({from: name, text: 'No callback'});
  });

  it('validates coordinates and identifies the sender of a location', async () => {
    const sender = join();
    const name = await receive(sender, 'identity');
    const next = receive(sender, 'newLocationMessage');
    for (const data of [null, {}, {latitude: '0', longitude: 0}, {latitude: 91, longitude: 0}, {latitude: 0, longitude: -181}]) {
      expect(await send(sender, 'createLocationMessage', data)).toBe(false);
    }
    expect(await send(sender, 'createLocationMessage', {latitude: 0, longitude: 0})).toBe(true);
    expect(await next).toMatchObject({from: name, url: 'https://www.google.com/maps?q=0,0'});
  });
});
